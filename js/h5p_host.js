// ============================================================================
// PSICOEDUCA ACADEMY - SISTEMA DE ALOJAMIENTO Y REPRODUCCIÓN H5P (GITHUB PAGES)
// Soporta paquetes H5P en /h5p/, archivos .h5p cargados localmente (ZIP nativo),
// URLs/Embeds externos y seguimiento de progreso vía eventos xAPI -> XP.
// ============================================================================

(function () {
    const STORAGE_CUSTOM_KEY = 'psicoeduca_h5p_custom';
    const STORAGE_PROGRESS_KEY = 'psicoeduca_h5p_progress';

    const DEFAULT_H5P_CATALOG = [
        {
            id: 'h5p-neuro-quiz',
            title: 'Neuroeducación y Procesos Cognitivos',
            description: 'Cuestionario interactivo H5P sobre lóbulos cerebrales, funciones ejecutivas, sistema límbico y su aplicación en el aula.',
            section: 'aprende',
            sourceType: 'repo',
            path: 'h5p/neuroeducacion-quiz',
            h5pLibrary: 'H5P.QuestionSet',
            competency: 'Neurociencia Educativa',
            xpReward: 50,
            duration: '5 min'
        },
        {
            id: 'h5p-objeciones-comerciales',
            title: 'Neuroventas y Manejo de Objeciones Consultivas',
            description: 'Simulación H5P de decisiones comerciales ante objeciones de precio, escucha activa y diagnóstico de valor.',
            section: 'comercial',
            sourceType: 'repo',
            path: 'h5p/objeciones-comerciales',
            h5pLibrary: 'H5P.QuestionSet',
            competency: 'Venta Consultiva & Negociación',
            xpReward: 50,
            duration: '5 min'
        }
    ];

    const getUserKey = () => localStorage.getItem('psicoeduca_active_user') || 'estudiante';

    const getCustomItems = () => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY)) || [];
        } catch (e) {
            return [];
        }
    };

    const saveCustomItems = (items) => {
        localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(items));
    };

    const getProgressMap = () => {
        try {
            const all = JSON.parse(localStorage.getItem(STORAGE_PROGRESS_KEY)) || {};
            return all[getUserKey()] || {};
        } catch (e) {
            return {};
        }
    };

    const saveProgressEntry = (contentId, entry) => {
        try {
            const all = JSON.parse(localStorage.getItem(STORAGE_PROGRESS_KEY)) || {};
            const uk = getUserKey();
            if (!all[uk]) all[uk] = {};
            all[uk][contentId] = entry;
            localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(all));
        } catch (e) {}
    };

    // Lector ligero de archivos .h5p (ZIP) en navegador sin dependencias externas
    const extractH5PArchive = async (file) => {
        const buffer = await file.arrayBuffer();
        const view = new DataView(buffer);
        const bytes = new Uint8Array(buffer);
        const decoder = new TextDecoder('utf-8');

        // Buscar End of Central Directory (0x06054b50)
        let eocdOffset = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
            if (view.getUint32(i, true) === 0x06054b50) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset === -1) throw new Error('El archivo no tiene una estructura ZIP/.h5p válida.');

        const cdOffset = view.getUint32(eocdOffset + 16, true);
        const totalEntries = view.getUint16(eocdOffset + 10, true);
        let ptr = cdOffset;
        const files = {};

        const inflateRaw = async (compressed) => {
            if (typeof DecompressionStream === 'undefined') {
                throw new Error('Tu navegador no soporta DecompressionStream para descomprimir .h5p.');
            }
            const ds = new DecompressionStream('deflate-raw');
            const writer = ds.writable.getWriter();
            writer.write(compressed);
            writer.close();
            const out = await new Response(ds.readable).arrayBuffer();
            return new Uint8Array(out);
        };

        for (let e = 0; e < totalEntries; e++) {
            if (view.getUint32(ptr, true) !== 0x02014b50) break;
            const compression = view.getUint16(ptr + 10, true);
            const compSize = view.getUint32(ptr + 20, true);
            const nameLen = view.getUint16(ptr + 28, true);
            const extraLen = view.getUint16(ptr + 30, true);
            const commentLen = view.getUint16(ptr + 32, true);
            const localHeaderOffset = view.getUint32(ptr + 42, true);
            const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
            ptr += 46 + nameLen + extraLen + commentLen;

            if (fileName === 'h5p.json' || fileName === 'content/content.json') {
                const lNameLen = view.getUint16(localHeaderOffset + 26, true);
                const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
                const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
                const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

                let contentBytes = rawSlice;
                if (compression === 8) {
                    contentBytes = await inflateRaw(rawSlice);
                } else if (compression !== 0) {
                    throw new Error(`Método de compresión ZIP no soportado (${compression}) en ${fileName}.`);
                }
                files[fileName] = JSON.parse(decoder.decode(contentBytes));
            }
        }

        if (!files['h5p.json'] || !files['content/content.json']) {
            throw new Error('No se encontró h5p.json o content/content.json dentro del paquete .h5p.');
        }

        return {
            h5pJson: files['h5p.json'],
            contentJson: files['content/content.json']
        };
    };

    const normalizeEmbedUrl = (input) => {
        const trimmed = (input || '').trim();
        if (!trimmed) return '';
        const match = trimmed.match(/src=["']([^"']+)["']/i);
        return match ? match[1] : trimmed;
    };

    const H5PHost = {
        getCatalog: () => [...DEFAULT_H5P_CATALOG, ...getCustomItems()],

        getBySection: (section) => {
            const all = H5PHost.getCatalog();
            if (!section || section === 'all') return all;
            return all.filter(item => item.section === section);
        },

        getProgress: (contentId) => {
            const map = getProgressMap();
            return map[contentId] || null;
        },

        renderSectionBlock: (section, heading = 'Contenidos Interactivos H5P') => {
            const items = H5PHost.getBySection(section);
            const progress = getProgressMap();

            return `
                <div class="h5p-section-block" style="margin-top: 32px; background: rgba(16, 27, 50, 0.55); border: 1px solid rgba(34, 211, 238, 0.25); border-radius: 20px; padding: 24px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 18px;">
                        <div>
                            <span style="font-size: 10.5px; font-weight: 800; color: var(--color-cyan); letter-spacing: 1.5px; text-transform: uppercase; font-family: var(--font-tech); display: inline-flex; align-items: center; gap: 6px;">
                                <i class="ph-bold ph-cube-transparent"></i> ECOSISTEMA H5P // GITHUB STATIC HOST
                            </span>
                            <h2 style="font-size: 20px; color: #fff; margin-top: 4px;">${heading}</h2>
                        </div>
                        <button class="hero-btn" style="font-size: 12.5px; padding: 9px 16px; background: rgba(34, 211, 238, 0.14); color: var(--color-cyan); border: 1px solid rgba(34, 211, 238, 0.4);" onclick="H5PHost.openManagerModal('${section}')">
                            <i class="ph-bold ph-upload-simple"></i> Cargar / Gestionar H5P
                        </button>
                    </div>

                    ${items.length === 0 ? `
                        <div style="padding: 24px; text-align: center; border: 1px dashed rgba(255,255,255,0.15); border-radius: 14px; color: var(--text-secondary);">
                            Aún no hay contenidos H5P asignados a esta sección. Haz clic en <strong>Cargar / Gestionar H5P</strong> para subir un paquete <code>.h5p</code> o vincular un enlace.
                        </div>
                    ` : `
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 18px;">
                            ${items.map(item => {
                                const done = progress[item.id];
                                const sourceLabel = item.sourceType === 'embed' ? 'Embed H5P' : item.sourceType === 'local_zip' ? 'Paquete .h5p Local' : 'Repo /h5p/';
                                return `
                                    <div class="route-card" style="margin: 0; display: flex; flex-direction: column; justify-content: space-between; border-color: ${done ? 'rgba(52, 211, 153, 0.45)' : 'rgba(34, 211, 238, 0.25)'};">
                                        <div>
                                            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
                                                <span class="route-badge" style="font-size: 10px;">${item.h5pLibrary || 'H5P'}</span>
                                                <span style="font-size: 11px; color: ${done ? 'var(--success)' : 'var(--warning)'}; font-weight: 700;">
                                                    ${done ? `<i class="ph-bold ph-check-circle"></i> Completado (${done.scorePct ?? 100}%)` : `+${item.xpReward || 40} XP`}
                                                </span>
                                            </div>
                                            <h3 style="font-size: 17px; color: #fff; margin-bottom: 6px;">${item.title}</h3>
                                            <p style="font-size: 13px; color: var(--text-secondary); line-height: 1.45; margin-bottom: 12px;">${item.description || ''}</p>
                                            <div style="display: flex; gap: 12px; font-size: 11.5px; color: var(--text-muted); margin-bottom: 14px;">
                                                <span><i class="ph-bold ph-folder-open"></i> ${sourceLabel}</span>
                                                <span><i class="ph-bold ph-clock"></i> ${item.duration || '5 min'}</span>
                                            </div>
                                        </div>
                                        <div style="display: flex; gap: 8px;">
                                            <button class="hero-btn" style="flex: 1; justify-content: center; font-size: 13px; padding: 10px 14px;" onclick="H5PHost.openPlayerModal('${item.id}')">
                                                <i class="ph-bold ph-play"></i> Abrir Contenido H5P
                                            </button>
                                            ${item.isCustom ? `
                                                <button class="icon-btn" title="Eliminar H5P personalizado" onclick="H5PHost.removeCustomItem('${item.id}')" style="color: var(--error); border-color: rgba(248,113,113,0.35);">
                                                    <i class="ph-bold ph-trash"></i>
                                                </button>
                                            ` : ''}
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `}
                </div>
            `;
        },

        openPlayerModal: (contentId) => {
            const item = H5PHost.getCatalog().find(c => c.id === contentId);
            if (!item) return;

            let modal = document.getElementById('h5p-player-modal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'h5p-player-modal';
                modal.className = 'modal-overlay';
                modal.style.zIndex = '2500';
                document.body.appendChild(modal);
            }

            let iframeSrc = '';
            if (item.sourceType === 'embed') {
                iframeSrc = item.embedUrl;
            } else if (item.sourceType === 'local_zip') {
                iframeSrc = `h5p/h5p-player.html?id=${encodeURIComponent(item.id)}`;
            } else {
                iframeSrc = `h5p/h5p-player.html?id=${encodeURIComponent(item.id)}&path=${encodeURIComponent(item.path)}`;
            }

            modal.innerHTML = `
                <div style="background: var(--bg-surface); border: 1px solid var(--border-glow); border-radius: 22px; width: 95%; max-width: 980px; height: 88vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 25px 60px rgba(0,0,0,0.85);">
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 16px 22px; border-bottom: 1px solid rgba(255,255,255,0.08); background: rgba(8, 13, 27, 0.85);">
                        <div>
                            <span style="font-size: 10px; font-weight: 800; color: var(--color-cyan); letter-spacing: 1.5px; text-transform: uppercase; font-family: var(--font-tech);">REPRODUCTOR H5P // ${item.competency || 'PSICOEDUCA'}</span>
                            <h3 style="font-size: 18px; color: #fff; margin-top: 2px;">${item.title}</h3>
                        </div>
                        <button class="icon-btn" onclick="H5PHost.closePlayerModal()" aria-label="Cerrar H5P"><i class="ph-bold ph-x"></i></button>
                    </div>
                    <div style="flex: 1; background: #080d1b; position: relative;">
                        <iframe id="h5p-active-iframe" src="${iframeSrc}" style="width: 100%; height: 100%; border: none;" allowfullscreen allow="microphone; camera; autoplay"></iframe>
                    </div>
                </div>
            `;
            modal.style.display = 'flex';

            if (item.sourceType === 'local_zip' && item.packageData) {
                const iframe = document.getElementById('h5p-active-iframe');
                iframe.onload = () => {
                    iframe.contentWindow.postMessage({
                        type: 'H5P_LOAD_PACKAGE',
                        h5pJson: item.packageData.h5pJson,
                        contentJson: item.packageData.contentJson,
                        title: item.title
                    }, '*');
                };
            }
        },

        closePlayerModal: () => {
            const modal = document.getElementById('h5p-player-modal');
            if (modal) {
                modal.style.display = 'none';
                modal.innerHTML = '';
            }
        },

        openManagerModal: (defaultSection = 'aprende') => {
            let modal = document.getElementById('h5p-manager-modal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'h5p-manager-modal';
                modal.className = 'modal-overlay';
                modal.style.zIndex = '2500';
                document.body.appendChild(modal);
            }

            modal.innerHTML = `
                <div style="background: var(--bg-surface); border: 1px solid var(--border-glow); border-radius: 22px; width: 94%; max-width: 720px; max-height: 88vh; overflow-y: auto; padding: 28px; box-shadow: 0 25px 60px rgba(0,0,0,0.85);">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
                        <div>
                            <span style="font-size: 10.5px; font-weight: 800; color: var(--color-cyan); text-transform: uppercase; letter-spacing: 1.4px; font-family: var(--font-tech);">ALOJAMIENTO H5P EN GITHUB PAGES</span>
                            <h2 style="font-size: 22px; color: #fff; margin-top: 2px;">Cargar o Registrar Contenido H5P</h2>
                        </div>
                        <button class="icon-btn" onclick="document.getElementById('h5p-manager-modal').style.display='none'"><i class="ph-bold ph-x"></i></button>
                    </div>

                    <div style="display: grid; gap: 14px;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                            <div>
                                <label style="display:block; font-size:12px; color:var(--text-secondary); margin-bottom:6px;">Título del Contenido</label>
                                <input type="text" id="h5p-input-title" placeholder="Ej: Quiz de Neuroventas" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-subtle); background:rgba(0,0,0,0.35); color:#fff;">
                            </div>
                            <div>
                                <label style="display:block; font-size:12px; color:var(--text-secondary); margin-bottom:6px;">Sección Destino</label>
                                <select id="h5p-input-section" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-subtle); background:#0f172a; color:#fff;">
                                    <option value="aprende" ${defaultSection === 'aprende' ? 'selected' : ''}>Aprendamos / Cursos (Aprende)</option>
                                    <option value="practica" ${defaultSection === 'practica' ? 'selected' : ''}>Laboratorio Experimental</option>
                                    <option value="comercial" ${defaultSection === 'comercial' ? 'selected' : ''}>Laboratorio comercial</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label style="display:block; font-size:12px; color:var(--text-secondary); margin-bottom:6px;">Descripción</label>
                            <input type="text" id="h5p-input-desc" placeholder="Breve descripción pedagógica o comercial..." style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-subtle); background:rgba(0,0,0,0.35); color:#fff;">
                        </div>

                        <div style="background: rgba(34, 211, 238, 0.06); border: 1px dashed rgba(34, 211, 238, 0.45); border-radius: 14px; padding: 16px;">
                            <strong style="color: var(--color-cyan); font-size: 13px; display:block; margin-bottom: 6px;"><i class="ph-bold ph-file-zip"></i> Opción A: Subir archivo .h5p desde tu equipo (Previsualización y guardado local)</strong>
                            <input type="file" id="h5p-file-input" accept=".h5p,.zip" style="color: var(--text-secondary); font-size: 13px; width: 100%;">
                        </div>

                        <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 16px;">
                            <strong style="color: #fff; font-size: 13px; display:block; margin-bottom: 6px;"><i class="ph-bold ph-link"></i> Opción B: Vincular URL / Iframe H5P externo o ruta en /h5p/</strong>
                            <input type="text" id="h5p-input-url" placeholder="https://... o ruta en el repo ej: h5p/mi-paquete" style="width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--border-subtle); background:rgba(0,0,0,0.35); color:#fff;">
                        </div>

                        <div id="h5p-manager-status" style="font-size: 13px; color: var(--text-secondary);"></div>

                        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px;">
                            <button class="filter-pill" onclick="document.getElementById('h5p-manager-modal').style.display='none'">Cancelar</button>
                            <button class="hero-btn" onclick="H5PHost.saveFromModal()">Guardar y Publicar en Sección</button>
                        </div>
                    </div>
                </div>
            `;
            modal.style.display = 'flex';
        },

        saveFromModal: async () => {
            const titleInput = document.getElementById('h5p-input-title')?.value.trim();
            const descInput = document.getElementById('h5p-input-desc')?.value.trim();
            const section = document.getElementById('h5p-input-section')?.value || 'aprende';
            const urlOrPath = document.getElementById('h5p-input-url')?.value.trim() || '';
            const file = document.getElementById('h5p-file-input')?.files?.[0];
            const statusEl = document.getElementById('h5p-manager-status');

            try {
                let newEntry = null;
                const id = 'h5p-custom-' + Date.now();

                if (file) {
                    if (statusEl) statusEl.innerHTML = 'Descomprimiendo y validando paquete <code>.h5p</code>...';
                    const pkg = await extractH5PArchive(file);
                    newEntry = {
                        id,
                        title: titleInput || pkg.h5pJson.title || file.name.replace(/\.h5p$/i, ''),
                        description: descInput || 'Contenido interactivo importado desde paquete .h5p.',
                        section,
                        sourceType: 'local_zip',
                        h5pLibrary: pkg.h5pJson.mainLibrary || 'H5P',
                        competency: section === 'comercial' ? 'Competencia Comercial' : 'Innovación Educativa',
                        xpReward: 50,
                        duration: '5 min',
                        isCustom: true,
                        packageData: pkg
                    };
                } else if (urlOrPath) {
                    const cleanUrl = normalizeEmbedUrl(urlOrPath);
                    const isHttp = /^https?:\/\//i.test(cleanUrl);
                    newEntry = {
                        id,
                        title: titleInput || 'Contenido H5P Vinculado',
                        description: descInput || (isHttp ? 'Contenido H5P incrustado vía URL externa.' : 'Contenido H5P alojado en el repositorio GitHub.'),
                        section,
                        sourceType: isHttp ? 'embed' : 'repo',
                        embedUrl: isHttp ? cleanUrl : undefined,
                        path: isHttp ? undefined : cleanUrl,
                        h5pLibrary: isHttp ? 'H5P.Embed' : 'H5P.Repo',
                        competency: section === 'comercial' ? 'Competencia Comercial' : 'Innovación Educativa',
                        xpReward: 40,
                        duration: '5 min',
                        isCustom: true
                    };
                } else {
                    if (statusEl) statusEl.innerHTML = '<span style="color: var(--error);">Selecciona un archivo .h5p o ingresa una URL / ruta de repositorio.</span>';
                    return;
                }

                const items = getCustomItems();
                items.unshift(newEntry);
                saveCustomItems(items);

                document.getElementById('h5p-manager-modal').style.display = 'none';
                if (window.app && window.app.navigate) {
                    if (section === 'aprende') window._activeAprendeTab = 'cursos';
                    window.app.navigate(section);
                }
            } catch (err) {
                if (statusEl) statusEl.innerHTML = `<span style="color: var(--error);">Error al procesar H5P: ${err.message}</span>`;
            }
        },

        removeCustomItem: (id) => {
            const filtered = getCustomItems().filter(i => i.id !== id);
            saveCustomItems(filtered);
            const activeNav = document.querySelector('.nav-link.active')?.getAttribute('data-target') || 'aprende';
            if (window.app && window.app.navigate) window.app.navigate(activeNav);
        }
    };

    // Escuchar eventos xAPI del reproductor H5P y otorgar XP en Psicoeduca Academy
    window.addEventListener('message', (event) => {
        const data = event.data;
        if (!data || data.source !== 'psicoeduca-h5p' || data.type !== 'xapi') return;

        const verbId = data.statement?.verb?.id || '';
        const isCompletion = verbId.endsWith('/completed') || verbId.endsWith('/passed');
        if (!isCompletion) return;

        const item = H5PHost.getCatalog().find(c => c.id === data.contentId);
        if (!item) return;

        const scaled = data.statement?.result?.score?.scaled;
        const scorePct = typeof scaled === 'number' ? Math.round(scaled * 100) : 100;
        const alreadyDone = H5PHost.getProgress(item.id);

        saveProgressEntry(item.id, {
            completedAt: Date.now(),
            scorePct
        });

        if (!alreadyDone && window.app && window.app.grantXP) {
            window.app.grantXP(item.xpReward || 40);
        }
    });

    window.H5PHost = H5PHost;
})();
