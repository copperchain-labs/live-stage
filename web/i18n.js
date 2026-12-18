/* Live Studio Unified 3-Language UI Translator (ES / EN / PT) */
(function () {
  const LANG_KEY = "gp200_lang_v1";

  // Canonical Spanish -> [English, Português]
  const DICT = {
    // Topbar & Navigation
    "Editor": ["Editor", "Editor"],
    "Global": ["Global", "Global"],
    "NAM": ["NAM", "NAM"],
    "Librería": ["Library", "Biblioteca"],
    "Studio": ["Studio", "Estúdio"],
    "Offline": ["Offline", "Offline"],
    "OTA": ["OTA", "OTA"],
    "Conectar": ["Connect", "Conectar"],
    "Reconectar": ["Reconnect", "Reconectar"],
    "Desconectado": ["Disconnected", "Desconectado"],
    "Conectando...": ["Connecting...", "Conectando..."],
    "Conectado": ["Connected", "Conectado"],
    "Volver": ["Back", "Voltar"],
    "‹ Volver": ["‹ Back", "‹ Voltar"],

    // Preset & Scenes Bar
    "NOMBRE": ["NAME", "NOME"],
    "Nombre": ["Name", "Nome"],
    "VOL": ["VOL", "VOL"],
    "BPM": ["BPM", "BPM"],
    "TAP": ["TAP", "TAP"],
    "ESCENAS": ["SCENES", "CENAS"],
    "Escenas": ["Scenes", "Cenas"],
    "BASE": ["BASE", "BASE"],
    "Modo Preset": ["Preset Mode", "Modo Preset"],
    "Modo Escenas": ["Scene Mode", "Modo Cenas"],
    "Guardar": ["Save", "Salvar"],
    "Guardar en GP-200": ["Save to GP-200", "Salvar na GP-200"],
    "GUARDAR EN GP-200": ["SAVE TO GP-200", "SALVAR NA GP-200"],
    "Exportar": ["Export", "Exportar"],
    "Importar": ["Import", "Importar"],
    "BORRADOR OFFLINE": ["OFFLINE DRAFT", "RASCUNHO OFFLINE"],
    "Nuevo preset sin guardar": ["Unsaved new preset", "Novo preset não salvo"],
    "MODO OFFLINE · PRESET LOCAL": ["OFFLINE MODE · LOCAL PRESET", "MODO OFFLINE · PRESET LOCAL"],
    "Sin guardar": ["Unsaved", "Não salvo"],
    "Guardado local": ["Saved locally", "Salvo localmente"],
    "En PC": ["On PC", "No PC"],

    // Signal Chain & Inspector
    "CADENA DE SEÑAL": ["SIGNAL CHAIN", "CADEIA DE SINAL"],
    "Cadena de Señal": ["Signal Chain", "Cadeia de Sinal"],
    "Copiar": ["Copy", "Copiar"],
    "COPIAR": ["COPY", "COPIAR"],
    "Pegar": ["Paste", "Colar"],
    "PEGAR": ["PASTE", "COLAR"],
    "Ficha": ["Info", "Ficha"],
    "ACTIVO": ["ACTIVE", "ATIVO"],
    "BYPASS": ["BYPASS", "BYPASS"],
    "ON": ["ON", "ON"],
    "OFF": ["OFF", "OFF"],
    "Seleccioná un bloque": ["Select a block", "Selecione um bloco"],
    "Sin perillas editables": ["No editable knobs", "Sem knobs editáveis"],
    "Este bloque no tiene parámetros editables (o está en NONE).": [
      "This block has no editable parameters (or is set to NONE).",
      "Este bloco não possui parâmetros editáveis (ou está em NONE).",
    ],

    // Gear Info
    "FICHA TÉCNICA · EMULACIÓN": ["TECH SHEET · EMULATION", "FICHA TÉCNICA · EMULAÇÃO"],
    "SONORIDAD": ["TONE CHARACTER", "SONORIDADE"],
    "USO IDEAL": ["IDEAL USE", "USO IDEAL"],
    "TIP PRÁCTICO": ["PRO TIP", "DICA PRÁTICA"],

    // Personalization Modal
    "Personalización": ["Personalization", "Personalização"],
    "PERSONALIZACIÓN UNIFICADA": ["UNIFIED PERSONALIZATION", "PERSONALIZAÇÃO UNIFICADA"],
    "Temas, Pedales y Perillas": ["Themes, Pedals & Knobs", "Temas, Pedais e Knobs"],
    "Elegí tema, idioma, pedales y perillas — todo se aplica en vivo.": [
      "Choose theme, language, pedals & knobs — changes apply live.",
      "Escolha tema, idioma, pedais e knobs — tudo aplica ao vivo.",
    ],
    "Restablecer": ["Reset", "Redefinir"],
    "TEMA VISUAL": ["VISUAL THEME", "TEMA VISUAL"],
    "COLOR Y AMBIENTE (20 ESTILOS · GLASS)": ["COLOR & MOOD (20 STYLES · GLASS)", "COR E AMBIENTE (20 ESTILOS · GLASS)"],
    "1. COLOR Y AMBIENTE (20 ESTILOS · GLASS)": ["1. COLOR & MOOD (20 STYLES · GLASS)", "1. COR E AMBIENTE (20 ESTILOS · GLASS)"],
    "Oscuro": ["Dark", "Escuro"],
    "Claro": ["Light", "Claro"],
    "1. TEMA VISUAL (20 ESTILOS)": ["1. VISUAL THEME (20 STYLES)", "1. TEMA VISUAL (20 ESTILOS)"],
    "20 ESTILOS · GLASS": ["20 STYLES · GLASS", "20 ESTILOS · GLASS"],
    "IDIOMA": ["LANGUAGE", "IDIOMA"],
    "IDIOMA / LANGUAGE / IDIOMA": ["LANGUAGE", "IDIOMA"],
    "IDIOMA (ES / EN / PT)": ["LANGUAGE (ES / EN / PT)", "IDIOMA (ES / EN / PT)"],
    "ESTILO DE PEDALES": ["PEDAL STYLE", "ESTILO DOS PEDAIS"],
    "2. ESTILO DE PEDALES EN LA CADENA": ["2. PEDAL CHAIN STYLE", "2. ESTILO DOS PEDAIS NA CADEIA"],
    "ESTILO DE PERILLAS (KNOBS)": ["KNOB STYLE", "ESTILO DOS KNOBS"],
    "3. ESTILO DE PERILLAS": ["3. KNOB STYLE", "3. ESTILO DOS KNOBS"],
    "Anillo LED": ["LED Ring", "Anel LED"],
    "Hardware": ["Hardware", "Hardware"],
    "Clásico": ["Classic", "Clássico"],
    "TAMAÑO DE INTERFAZ (ZOOM PC)": ["INTERFACE SIZE (PC ZOOM)", "TAMANHO DA INTERFACE (ZOOM PC)"],
    "Achicar interfaz (Ctrl -)": ["Shrink interface (Ctrl -)", "Diminuir interface (Ctrl -)"],
    "Agrandar interfaz (Ctrl +)": ["Enlarge interface (Ctrl +)", "Aumentar interface (Ctrl +)"],
    "Tamaño normal (Ctrl 0)": ["Normal size (Ctrl 0)", "Tamanho normal (Ctrl 0)"],

    // Global Settings & I/O
    "Ajustes Globales": ["Global Settings", "Ajustes Globais"],
    "AJUSTES GLOBALES": ["GLOBAL SETTINGS", "AJUSTES GLOBAIS"],
    "Entrada y Salida": ["Input & Output", "Entrada e Saída"],
    "ENTRADA Y SALIDA": ["INPUT & OUTPUT", "ENTRADA E SAÍDA"],
    "Volumen Maestro": ["Master Volume", "Volume Master"],
    "Nivel de Entrada": ["Input Level", "Nível de Entrada"],
    "Modo de Entrada": ["Input Mode", "Modo de Entrada"],
    "Monitor USB": ["USB Monitor", "Monitor USB"],
    "EQ Global": ["Global EQ", "EQ Global"],
    "EQ GLOBAL": ["GLOBAL EQ", "EQ GLOBAL"],
    "Caja de Ritmos": ["Drum Machine", "Bateria Eletrônica"],
    "CAJA DE RITMOS": ["DRUM MACHINE", "BATERIA ELETRÔNICA"],
    "Ritmos": ["Drums", "Bateria"],
    "Patrón": ["Pattern", "Padrão"],
    "Volumen": ["Volume", "Volume"],
    "Reproducir": ["Play", "Tocar"],
    "Detener": ["Stop", "Parar"],
    "Sin Cabina": ["No Cab", "Sem Gabinete"],
    "Sin Cabina (L)": ["No Cab (L)", "Sem Gabinete (L)"],
    "Sin Cabina (R)": ["No Cab (R)", "Sem Gabinete (R)"],
    "Pedal de Expresión": ["Expression Pedal", "Pedal de Expressão"],
    "Respaldo Completo": ["Full Backup", "Backup Completo"],
    "Respaldos": ["Backups", "Backups"],
    "Idioma": ["Language", "Idioma"],
    "Cerrar": ["Close", "Fechar"],
    "Cancelar": ["Cancel", "Cancelar"],
    "Aplicar": ["Apply", "Aplicar"],
    "Aceptar": ["OK", "OK"],
    "Eliminar": ["Delete", "Excluir"],
    "Editar": ["Edit", "Editar"],
    "Cargar": ["Load", "Carregar"],
    "Descargar": ["Download", "Baixar"],
    "Subir": ["Upload", "Enviar"],
    "Subir a GP-200": ["Upload to GP-200", "Enviar para GP-200"],
    "Actualizar": ["Refresh", "Atualizar"],

    // NAM / TONE3000 / IRs
    "Capturas e IRs": ["Captures & IRs", "Capturas e IRs"],
    "CAPTURAS E IRS": ["CAPTURES & IRS", "CAPTURAS E IRS"],
    "Buscar": ["Search", "Buscar"],
    "Solo NAM A2 Lite": ["NAM A2 Lite Only", "Apenas NAM A2 Lite"],
    "Todos los modelos": ["All models", "Todos os modelos"],
    "Amplis": ["Amps", "Amps"],
    "Pedales": ["Pedals", "Pedais"],
    "Cabinas / IRs": ["Cabs / IRs", "Gabinetes / IRs"],
    "Elegir destino": ["Choose destination", "Escolher destino"],
    "Subir archivo .nam": ["Upload .nam file", "Enviar arquivo .nam"],
    "Subir archivo .wav": ["Upload .wav file", "Enviar arquivo .wav"],
    "Slots NAM": ["NAM Slots", "Slots NAM"],
    "Slots IR de Usuario": ["User IR Slots", "Slots IR do Usuário"],

    // Offline & Library
    "Librería Offline": ["Offline Library", "Biblioteca Offline"],
    "LIBRERÍA OFFLINE": ["OFFLINE LIBRARY", "BIBLIOTECA OFFLINE"],
    "Mis Presets": ["My Presets", "Meus Presets"],
    "Nuevo preset": ["New preset", "Novo preset"],
    "+ Nuevo preset": ["+ New preset", "+ Novo preset"],
    "Importar .prst": ["Import .prst", "Importar .prst"],
    "Exportar .prst": ["Export .prst", "Exportar .prst"],
    "Sincronizar con PC": ["Sync with PC", "Sincronizar com PC"],
    "Enviar a GP-200": ["Send to GP-200", "Enviar para GP-200"],

    // Connection & OTA
    "CONEXIÓN": ["CONNECTION", "CONEXÃO"],
    "Conexión": ["Connection", "Conexão"],
    "Buscar PC automáticamente": ["Auto-discover PC", "Buscar PC automaticamente"],
    "Conectar por Wi-Fi": ["Connect via Wi-Fi", "Conectar via Wi-Fi"],
    "Conectar por USB": ["Connect via USB", "Conectar via USB"],
    "Usar en Modo Offline": ["Use Offline Mode", "Usar Modo Offline"],
    "Actualización de Live Studio": ["Live Studio Update", "Atualização do Live Studio"],
    "ACTUALIZACIÓN": ["UPDATE", "ATUALIZAÇÃO"],
    "Buscar e instalar actualización": ["Check & install update", "Buscar e instalar atualização"],
    "Buscar actualizaciones": ["Check for updates", "Buscar atualizações"],
    "Versión instalada": ["Installed version", "Versão instalada"],
    "Actualización automática": ["Automatic updates", "Atualização automática"],
    "SELECCIONAR OPCIÓN": ["SELECT OPTION", "SELECIONAR OPÇÃO"],

    // Placeholders
    "Buscar preset (01-A o nombre)...": ["Search preset (01-A or name)...", "Buscar preset (01-A ou nome)..."],
    "Buscar 01-A o nombre del patch...": ["Search 01-A or patch name...", "Buscar 01-A ou nome do patch..."],
    "Buscar amplis, pedales, IRs en TONE3000...": ["Search amps, pedals, IRs on TONE3000...", "Buscar amps, pedais, IRs no TONE3000..."],
    "Buscar...": ["Search...", "Buscar..."],
    "Nombre del preset (1-16)": ["Preset name (1-16)", "Nome do preset (1-16)"],
    "Atajos de teclado": ["Keyboard Shortcuts", "Atalhos de Teclado"],
    "Atajos de Teclado · GP-200 Mod Studio": ["Keyboard Shortcuts · Live Studio", "Atalhos de Teclado · Live Studio"],

    // PC Editor, Dual Chain, DSP, Patch Settings, Shortcuts
    "Sin conectar": ["Not connected", "Desconectado"],
    "Preset anterior": ["Previous preset", "Preset anterior"],
    "Preset siguiente": ["Next preset", "Próximo preset"],
    "Nuevo": ["New", "Novo"],
    "Guardar borrador": ["Save draft", "Salvar rascunho"],
    "Probar en GP-200": ["Audition on GP-200", "Testar na GP-200"],
    "Volver a GP-200": ["Back to GP-200", "Voltar para GP-200"],
    "MONITOR DE DSP · BLOQUE POR BLOQUE": ["DSP MONITOR · BLOCK BY BLOCK", "MONITOR DE DSP · BLOCO POR BLOCO"],
    "DUAL CHAIN · RUTAS PARALELAS": ["DUAL CHAIN · PARALLEL PATHS", "DUAL CHAIN · ROTAS PARALELAS"],
    "Dividí la cadena en dos ramas independientes y mezclalas con alineación de fase.": [
      "Split the signal chain into two independent paths and blend them with phase alignment.",
      "Divida a cadeia em dois caminhos independentes e misture com alinhamento de fase.",
    ],
    "FASE B (Ø)": ["PHASE B (Ø)", "FASE B (Ø)"],
    "Aplicar Dual Chain": ["Apply Dual Chain", "Aplicar Dual Chain"],
    "START (INICIO A)": ["START (PATH A)", "START (INÍCIO A)"],
    "SPLIT (A | B)": ["SPLIT (A | B)", "SPLIT (A | B)"],
    "END (MEZCLA)": ["END (MERGE)", "END (MISTURA)"],
    "BLEND A / B": ["BLEND A / B", "BLEND A / B"],
    "ALIGN (FASE)": ["ALIGN (PHASE)", "ALIGN (FASE)"],
    "MENÚ GLOBAL GP-200": ["GP-200 GLOBAL MENU", "MENU GLOBAL GP-200"],
    "Footswitches & Modos": ["Footswitches & Modes", "Footswitches e Modos"],
    "Entrada / Salida & USB": ["Input / Output & USB", "Entrada / Saída e USB"],
    "Global EQ (4 Bandas)": ["Global EQ (4-Band)", "EQ Global (4 Bandas)"],
    "MIDI & Clock": ["MIDI & Clock", "MIDI e Clock"],
    "EXP Externo & Ritmos": ["External EXP & Drums", "EXP Externo e Bateria"],
    "Releer Global": ["Reload Global", "Recarregar Global"],
    "Pedalera de Footswitches (FS 1 – FS 8)": ["Footswitch Board (FS 1 – FS 8)", "Pedaleira de Footswitches (FS 1 – FS 8)"],
    "Cambiá el modo activo de la GP-200 y personalizá la acción TAP y HOLD de cada pedal.": [
      "Switch the active GP-200 mode and customize TAP and HOLD actions for each footswitch.",
      "Altere o modo ativo da GP-200 e personalize as ações TAP e HOLD de cada footswitch.",
    ],
    "Mis Presets Offline": ["My Offline Presets", "Meus Presets Offline"],
    "Crear desde cero": ["Create from scratch", "Criar do zero"],
    "Clonar sonido actual": ["Clone current tone", "Clonar timbre atual"],
    "Importar .prst / .json": ["Import .prst / .json", "Importar .prst / .json"],
    "Librería de Presets (01-A a 64-D)": ["Preset Library (01-A to 64-D)", "Biblioteca de Presets (01-A a 64-D)"],
    "Hacé clic en cualquier preset para cargarlo en vivo en la GP-200.": [
      "Click any preset to load it live on your GP-200.",
      "Clique em qualquer preset para carregá-lo ao vivo na GP-200.",
    ],
    "Leer rango": ["Read range", "Ler intervalo"],
    "Backup completo (256)": ["Full Backup (256)", "Backup completo (256)"],
    "Ajustes del Preset Activo · CTRL, EXP 1/2, Quick Knobs & FX Loop": [
      "Active Preset Settings · CTRL, EXP 1/2, Quick Knobs & FX Loop",
      "Ajustes do Preset Ativo · CTRL, EXP 1/2, Quick Knobs e FX Loop",
    ],
    "Los cambios se aplican en vivo (y también funcionan en Modo Offline). Recordá guardar el preset.": [
      "Changes apply live (and also work in Offline Mode). Remember to save your preset.",
      "As alterações aplicam ao vivo (e funcionam no Modo Offline). Lembre-se de salvar o preset.",
    ],
    "Aplicar Loop / Pan": ["Apply Loop / Pan", "Aplicar Loop / Pan"],
    "Espacio": ["Space", "Espaço"],
    "Activar / Bypass del bloque seleccionado": ["Toggle / Bypass selected block", "Ativar / Bypass do bloco selecionado"],
    "Cambiar a Escena A, B, C o D": ["Switch to Scene A, B, C or D", "Alternar para Cena A, B, C ou D"],
    "Volver a Escena BASE": ["Return to BASE Scene", "Voltar para Cena BASE"],
    "Preset anterior / siguiente": ["Previous / next preset", "Preset anterior / próximo"],
    "Bloque anterior / siguiente en la cadena": ["Previous / next block in chain", "Bloco anterior / próximo na cadeia"],
    "Tap Tempo (ajusta BPM en vivo)": ["Tap Tempo (live BPM)", "Tap Tempo (ajusta BPM ao vivo)"],
    "Deshacer / Rehacer cambio de tono": ["Undo / Redo tone edit", "Desfazer / Refazer alteração"],
    "Guardar preset (GP-200 o archivo Offline)": ["Save preset (GP-200 or Offline file)", "Salvar preset (GP-200 ou Offline)"],
    "Abrir / cerrar esta ayuda": ["Open / close this help", "Abrir / fechar esta ajuda"],
    "ENTRADA · IN": ["INPUT · IN", "ENTRADA · IN"],
    "SALIDA · OUT": ["OUTPUT · OUT", "SAÍDA · OUT"],
    "Editás tranquilo sin tocar tu pedalera · Guardalo en tu biblioteca o probalo en vivo cuando quieras.": [
      "Edit freely without touching your pedalboard · Save to your library or audition live anytime.",
      "Edite tranquilo sem mexer na pedaleira · Salve na biblioteca ou teste ao vivo quando quiser.",
    ],
    "PERILLAS 1–6": ["KNOBS 1–6", "KNOBS 1–6"],
    "Página anterior": ["Previous page", "Página anterior"],
    "Página siguiente": ["Next page", "Próxima página"],

    // Complete PC & Android UI coverage (Settings, I/O, Global, TONE3000, NAM/IR, Offline, OTA, Firmware, Connection)
    "Nuevo": ["New", "Novo"],
    "＋ Nuevo": ["＋ New", "＋ Novo"],
    "Crear desde cero": ["Create from scratch", "Criar do zero"],
    "＋ Crear desde cero": ["＋ Create from scratch", "＋ Criar do zero"],
    "Clonar actual": ["Clone current", "Clonar atual"],
    "⧉ Clonar actual": ["⧉ Clone current", "⧉ Clonar atual"],
    "Releer Global": ["Reload Global", "Recarregar Global"],
    "↻ Releer Global": ["↻ Reload Global", "↻ Recarregar Global"],
    "Desconectar": ["Disconnect", "Desconectar"],
    "Guardar Key": ["Save Key", "Salvar Key"],
    "Últimos": ["Latest", "Recentes"],
    "Pedalera": ["Pedalboard", "Pedaleira"],
    "Estudio": ["Studio", "Estúdio"],
    "Función": ["Function", "Função"],
    "Música": ["Music", "Música"],
    "Afinador": ["Tuner", "Afinador"],
    "Abrir Patcher": ["Open Patcher", "Abrir Patcher"],
    "Abrir en TONE3000 ↗": ["Open on TONE3000 ↗", "Abrir no TONE3000 ↗"],
    "Guardar .bin": ["Save .bin", "Salvar .bin"],
    "Descargar .bin": ["Download .bin", "Baixar .bin"],
    "⬇ Descargar .bin": ["⬇ Download .bin", "⬇ Baixar .bin"],
    "Cargar .nam": ["Upload .nam", "Carregar .nam"],
    "⬆ Cargar .nam": ["⬆ Upload .nam", "⬆ Carregar .nam"],
    "Cargar .wav": ["Upload .wav", "Carregar .wav"],
    "⬆ Cargar .wav": ["⬆ Upload .wav", "⬆ Carregar .wav"],
    "Subir IR a GP-200": ["Upload IR to GP-200", "Enviar IR para GP-200"],
    "⬆ Subir al slot elegido": ["⬆ Upload to selected slot", "⬆ Enviar ao slot escolhido"],
    "⬇ Cargar en pedalera": ["⬇ Load to pedalboard", "⬇ Carregar na pedaleira"],
    "⬇ Descargar offline": ["⬇ Download offline", "⬇ Baixar offline"],
    "⬇ Exportar .json": ["⬇ Export .json", "⬇ Exportar .json"],
    "⬆ Importar .json": ["⬆ Import .json", "⬆ Importar .json"],
    "⬇ Traer": ["⬇ Pull", "⬇ Importar"],
    "⬇ Buscar e instalar actualización (APK)": ["⬇ Check & install update (APK)", "⬇ Buscar e instalar atualização (APK)"],
    "↻ Buscar USB": ["↻ Scan USB", "↻ Buscar USB"],
    "↻ Buscar en GitHub (requiere Wi-Fi)": ["↻ Check GitHub (requires Wi-Fi)", "↻ Verificar no GitHub (requer Wi-Fi)"],
    "▶ Reproducir Ritmo": ["▶ Play Rhythm", "▶ Tocar Ritmo"],
    "▶ Oír": ["▶ Listen", "▶ Ouvir"],
    "Renombrar slot": ["Rename slot", "Renomear slot"],
    "Color propio:": ["Custom color:", "Cor própria:"],
    "Carpeta local:": ["Local folder:", "Pasta local:"],
    "Guardar como Stock Original": ["Save as Stock Original", "Salvar como Stock Original"],
    "Guardar como Firmware Mod": ["Save as Mod Firmware", "Salvar como Firmware Mod"],
    "Stock Original (volver a fábrica)": ["Stock Original (factory restore)", "Stock Original (voltar de fábrica)"],
    "Guía Segura: Actualizar Mod o Volver a Stock": ["Safe Guide: Update Mod or Restore Stock", "Guia Seguro: Atualizar Mod ou Voltar ao Stock"],
    "Custom Firmware Studio (UI Pantalla + LEDs + TNT)": ["Custom Firmware Studio (LCD UI + LEDs + TNT)", "Custom Firmware Studio (Tela LCD + LEDs + TNT)"],
    "Renderizado directo con los 146 gráficos emWin RLE reales de tu binario. Sin mover punteros y con recálculo automático de checksum.": [
      "Direct rendering using the 146 real emWin RLE graphics from your binary. Zero pointer shifts with automatic checksum recalculation.",
      "Renderização direta com os 146 gráficos emWin RLE reais do seu binário. Sem mover ponteiros e com recálculo automático de checksum.",
    ],
    "1. ESTILO DE BLOQUES DE EFECTOS EN LA PANTALLA": ["1. EFFECT BLOCK STYLE ON LCD", "1. ESTILO DOS BLOCOS DE EFEITOS NA TELA"],
    "2. TEMA VISUAL DE LA PANTALLA LCD": ["2. LCD SCREEN VISUAL THEME", "2. TEMA VISUAL DA TELA LCD"],
    "3. COLOR DEL LED SAVE (MÁSCARA RGB 1–7)": ["3. SAVE LED COLOR (RGB MASK 1–7)", "3. COR DO LED SAVE (MÁSCARA RGB 1–7)"],
    "3. Modo Bootloader": ["3. Bootloader Mode", "3. Modo Bootloader"],
    "Biblioteca de Firmwares (.bin Stock & Mod)": ["Firmware Library (.bin Stock & Mod)", "Biblioteca de Firmwares (.bin Stock & Mod)"],
    "· Verificación SHA-256 automática.": ["· Automatic SHA-256 verification.", "· Verificação SHA-256 automática."],
    ", funciona 100% offline desde acá mismo.": [", works 100% offline right from here.", ", funciona 100% offline direto daqui."],
    "Tocá \"Buscar en GitHub\" para ver la última versión publicada por Goaltoday.": [
      "Tap \"Check GitHub\" to see the latest release published by Goaltoday.",
      "Toque em \"Verificar no GitHub\" para ver a última versão publicada por Goaltoday.",
    ],
    "Respaldá tus 256 presets en": ["Back up your 256 presets in", "Faça backup dos seus 256 presets em"],
    "con un clic.": ["with one click.", "com um clique."],
    "Abrí el patcher": ["Open the patcher", "Abra o patcher"],
    "descargado, cargá tu": ["downloaded, load your", "baixado, carregue seu"],
    "stock v1.8.0/1.8.2 y generá el": ["stock v1.8.0/1.8.2 and generate the", "stock v1.8.0/1.8.2 e gere o"],
    "Desconectá la fuente de 9V. Mantené apretados los": ["Unplug the 9V power supply. Hold down the", "Desconecte a fonte de 9V. Segure os"],
    "2 footswitches centrales superiores + perilla PARA": ["2 upper-center footswitches + PARA knob", "2 footswitches centrais superiores + knob PARA"],
    "y volvé a enchufar la fuente.": ["and plug power back in.", "e reconecte a fonte."],
    "Usá el updater oficial de Valeton (Windows o VM KVM con USB passthrough) y elegí el": [
      "Use the official Valeton updater (Windows or KVM VM with USB passthrough) and choose the",
      "Use o updater oficial da Valeton (Windows ou VM KVM com USB passthrough) e escolha o",
    ],
    "nuevo o el stock original. No desconectes hasta que reinicie.": [
      "new or original stock file. Do not unplug until it reboots.",
      "novo ou stock original. Não desconecte até reiniciar.",
    ],

    // Global, I/O, MIDI, EXP, Drum
    "COMBINACIONES DOBLES (TAP SIMULTÁNEO)": ["DUAL COMBINATIONS (SIMULTANEOUS TAP)", "COMBINAÇÕES DUPLAS (TOQUE SIMULTÂNEO)"],
    "Entrada, Cabina y Pantalla": ["Input, Cabinet & Display", "Entrada, Gabinete e Tela"],
    "Ajustes de nivel de guitarra, simulación de cabina por canal y vista principal de la pantalla LCD.": [
      "Guitar input level, per-channel cab simulation, and main LCD screen view settings.",
      "Ajustes de nível da guitarra, simulação de gabinete por canal e vista principal da tela LCD.",
    ],
    "Controlá la señal Wet/Dry que sale por USB a tu DAW en Linux y el volumen de monitoreo.": [
      "Control the Wet/Dry USB signal sent to your DAW and monitoring volume.",
      "Controle o sinal Wet/Dry enviado por USB ao seu DAW e o volume de monitoramento.",
    ],
    "Global EQ · Paramétrico de 4 Bandas": ["Global EQ · 4-Band Parametric", "Global EQ · Paramétrico de 4 Bandas"],
    "GLOBAL EQ · PARAMÉTRICO 4 BANDAS": ["GLOBAL EQ · 4-BAND PARAMETRIC", "GLOBAL EQ · PARAMÉTRICO 4 BANDAS"],
    "Ecualización global en la salida principal (se aplica a todos los presets).": [
      "Global EQ on the main output (applies to all presets).",
      "Equalização global na saída principal (aplica-se a todos os presets).",
    ],
    "Se aplica a la salida principal de toda la GP-200.": [
      "Applied to the main output across the entire GP-200.",
      "Aplica-se à saída principal de toda a GP-200.",
    ],
    "Configuración MIDI y Clock": ["MIDI & Clock Settings", "Configuração MIDI e Clock"],
    "Canales DIN 5-pin y USB-MIDI. Nota: si elegís Clock externo, el TAP Tempo físico queda sincronizado al reloj entrante.": [
      "DIN 5-pin and USB-MIDI channels. Note: with external Clock enabled, physical TAP Tempo syncs to the incoming clock.",
      "Canais DIN 5-pin e USB-MIDI. Nota: com Clock externo ativado, o TAP Tempo físico sincroniza com o clock recebido.",
    ],
    "Pedal EXP2 / Footswitches Externos": ["EXP2 Pedal / External Footswitches", "Pedal EXP2 / Footswitches Externos"],
    "Configurá el jack TRS trasero EXP2/FS para un pedal de expresión externo o 1–2 switches adicionales.": [
      "Configure the rear EXP2/FS TRS jack for an external expression pedal or 1–2 extra switches.",
      "Configure o jack TRS traseiro EXP2/FS para um pedal de expressão externo ou 1–2 switches extras.",
    ],
    "PATRÓN DE BATERÍA (100 RITMOS)": ["DRUM PATTERN (100 RHYTHMS)", "PADRÃO DE BATERIA (100 RITMOS)"],
    "Patrón de batería": ["Drum pattern", "Padrão de bateria"],
    "Volumen Batería": ["Drum Volume", "Volume da Bateria"],
    "Tempo Batería": ["Drum Tempo", "Tempo da Bateria"],
    "Volumen del Preset": ["Preset Volume", "Volume do Preset"],
    "Master Volume (Global)": ["Master Volume (Global)", "Volume Master (Global)"],
    "Guardar Preset en GP-200": ["Save Preset to GP-200", "Salvar Preset na GP-200"],
    "Guardar preset en GP-200": ["Save preset to GP-200", "Salvar preset na GP-200"],
    "A.GT (Acústica)": ["A.GT (Acoustic)", "A.GT (Violão)"],
    "E.GT (Eléctrica)": ["E.GT (Electric)", "E.GT (Guitarra)"],
    "OFF (con Cab)": ["OFF (with Cab)", "OFF (com Cab)"],
    "ON (sin Cab)": ["ON (No Cab)", "ON (sem Cab)"],
    "CONFIGURACIÓN GLOBAL GP-200": ["GP-200 GLOBAL SETTINGS", "CONFIGURAÇÃO GLOBAL GP-200"],
    "Modo de Footswitches": ["Footswitch Mode", "Modo dos Footswitches"],
    "ENTRADA (IN) & SALIDA (OUT) GLOBAL": ["GLOBAL INPUT (IN) & OUTPUT (OUT)", "ENTRADA (IN) & SAÍDA (OUT) GLOBAL"],
    "PEDALES EXT": ["EXT PEDALS", "PEDAIS EXT"],
    "TALÓN 0%": ["HEEL 0%", "CALCANHAR 0%"],
    "ARCHIVO IMPULSO .WAV": [".WAV IMPULSE FILE", "ARQUIVO IMPULSO .WAV"],
    "CURVA DE FRECUENCIA DEL IR (25 HZ – 20 KHZ)": ["IR FREQUENCY RESPONSE (25 HZ – 20 KHZ)", "CURVA DE FREQUÊNCIA DO IR (25 HZ – 20 KHZ)"],
    "Elegí un .wav para previsualizar su curva": ["Choose a .wav file to preview its curve", "Escolha um .wav para visualizar sua curva"],
    "Seleccioná un slot IR (01–20) y cargá un archivo .wav para ver su curva y subirlo.": [
      "Select an IR slot (01–20) and load a .wav file to preview its curve and upload it.",
      "Selecione um slot IR (01–20) e carregue um arquivo .wav para ver sua curva e enviar.",
    ],
    "Capturas (.nam)": ["Captures (.nam)", "Capturas (.nam)"],
    "TONE3000 · CAPTURAS NAM A2 LITE": ["TONE3000 · NAM A2 LITE CAPTURES", "TONE3000 · CAPTURAS NAM A2 LITE"],
    "Buscá cualquier ampli, pedal o IR en TONE3000 para guardarlo en tus listas.": [
      "Search any amp, pedal or IR on TONE3000 to save it to your lists.",
      "Busque qualquer ampli, pedal ou IR no TONE3000 para salvar nas suas listas.",
    ],
    "Buscá amplis y pedales NAM compatibles con tu GP-200.": [
      "Search NAM amps & pedals compatible with your GP-200.",
      "Busque amplis e pedais NAM compatíveis com sua GP-200.",
    ],
    "Desactivado = todos": ["Off = all", "Desativado = todos"],
    "Tocá": ["Tap", "Toque"],
    "o buscá un ampli arriba (requiere estar conectado a tu PC con TONE3000 autorizado, o tocá": [
      "or search an amp above (requires PC connection with TONE3000 signed in, or tap",
      "ou busque um ampli acima (requer conexão ao PC com TONE3000 autorizado, ou toque",
    ],
    "para explorar directo en el navegador).": ["to browse directly in your browser).", "para explorar direto no navegador)."],
    "¿EN QUÉ BLOQUE CARGAR?": ["WHICH BLOCK TO LOAD INTO?", "EM QUAL BLOCO CARREGAR?"],
    "CARGAR EN LA GP-200": ["LOAD TO GP-200", "CARREGAR NA GP-200"],
    "Slot NAM destino en GP-200": ["Target NAM slot on GP-200", "Slot NAM de destino na GP-200"],

    // Offline, OTA & Connection
    "Armá sonidos sin la pedalera o traelos desde tu celular. Guardados en": [
      "Build tones without the pedalboard or pull them from your phone. Saved in",
      "Monte timbres sem a pedaleira ou traga do celular. Salvos em",
    ],
    "GUARDADOS EN ESTE TELÉFONO": ["SAVED ON THIS PHONE", "SALVOS NESTE CELULAR"],
    "TRAER PRESETS DESDE TU PC": ["PULL PRESETS FROM YOUR PC", "TRAZER PRESETS DO SEU PC"],
    "RESPALDO E IMPORTACIÓN": ["BACKUP & IMPORT", "BACKUP E IMPORTAÇÃO"],
    "MODO OFFLINE (SIN PC NI PEDALERA)": ["OFFLINE MODE (NO PC OR PEDALBOARD)", "MODO OFFLINE (SEM PC NEM PEDALEIRA)"],
    "GP-200 DIRECTO POR CABLE USB-C (SIN PC)": ["GP-200 DIRECT VIA USB-C CABLE (NO PC)", "GP-200 DIRETO POR CABO USB-C (SEM PC)"],
    "CONEXIÓN · GP-200 MOD STUDIO": ["CONNECTION · LIVE STUDIO", "CONEXÃO · LIVE STUDIO"],
    "Elegí cómo querés conectarte": ["Choose how you want to connect", "Escolha como deseja conectar"],
    "Buscar mi PC (Wi-Fi / Hotspot)": ["Find my PC (Wi-Fi / Hotspot)", "Buscar meu PC (Wi-Fi / Hotspot)"],
    "Buscar mi PC": ["Find my PC", "Buscar meu PC"],
    "Buscar PC": ["Find PC", "Buscar PC"],
    "Red Casa": ["Home Wi-Fi", "Rede Casa"],
    "Conexión manual por IP": ["Manual IP connection", "Conexão manual por IP"],
    "Conectar manualmente": ["Connect manually", "Conectar manualmente"],
    "Activá el": ["Turn on", "Ative o"],
    "Hotspot de tu teléfono": ["your phone's Hotspot", "Hotspot do seu celular"],
    "(o usá el mismo Wi-Fi) y tocá": ["(or use the same Wi-Fi) and tap", "(ou use o mesmo Wi-Fi) e toque"],
    "Enchufá un cable": ["Plug a cable", "Conecte um cabo"],
    "directo del teléfono a la Valeton GP-200 para editar presets, cadena, modelos y perillas sin llevar la PC al show.": [
      "straight from your phone to the Valeton GP-200 to edit presets, chain, models & knobs without bringing a PC to the gig.",
      "direto do celular para a Valeton GP-200 para editar presets, cadeia, modelos e knobs sem levar o PC ao show.",
    ],
    "Conectar GP-200 por USB-C": ["Connect GP-200 via USB-C", "Conectar GP-200 via USB-C"],
    "Creá y editá presets completos con los 300+ efectos de la GP-200 donde quieras. Al volver a casa los sincronizás como": [
      "Create and edit complete presets with 300+ GP-200 effects anywhere. Back home, sync them as",
      "Crie e edite presets completos com os 300+ efeitos da GP-200 onde quiser. Ao voltar para casa sincronize como",
    ],
    "reales en tu PC con un toque.": ["files to your PC in one tap.", "reais no seu PC com um toque."],
    "Entrar en Modo Offline": ["Enter Offline Mode", "Entrar no Modo Offline"],
    "Catálogo listo": ["Catalog ready", "Catálogo pronto"],
    "Nueva versión disponible en tu PC": ["New version available on your PC", "Nova versão disponível no seu PC"],
    "ACTUALIZAR APP DESDE TU PC": ["UPDATE APP FROM YOUR PC", "ATUALIZAR APP DO SEU PC"],
    "Actualizá la app directo desde tu PC sin volver a mandar archivos.": [
      "Update the app directly from your PC without transferring files manually.",
      "Atualize o app direto do seu PC sem precisar enviar arquivos de novo.",
    ],
    "Actualizar automáticamente desde mi PC": ["Auto-update from my PC", "Atualizar automaticamente do meu PC"],
    "Actualizar UI (0.5s)": ["Update UI (0.5s)", "Atualizar UI (0.5s)"],
    "Instalar nuevo APK": ["Install new APK", "Instalar novo APK"],
    "ACTUALIZACIÓN EN LA NUBE (SIN PC · GITHUB)": ["CLOUD UPDATE (NO PC · OTA)", "ATUALIZAÇÃO NA NUVEM (SEM PC · OTA)"],
    "Guardá tu repo de GitHub para que la app se actualice sola por 4G/Wi-Fi sin conectarte a la PC.": [
      "Keep cloud updates active so the app updates over Wi-Fi/4G without connecting to your PC.",
      "Mantenha as atualizações na nuvem ativas para o app atualizar por Wi-Fi/4G sem precisar do PC.",
    ],
    "Cada actualización incluye la app y la interfaz completas en una sola APK.": [
      "Each update includes the full app and interface in a single APK.",
      "Cada atualização inclui o app e a interface completos em um único APK.",
    ],
    "Copiá presets offline de tu computadora al teléfono para editarlos fuera de casa.": [
      "Copy offline presets from your computer to your phone to edit them anywhere.",
      "Copie presets offline do seu computador para o celular para editar fora de casa.",
    ],
    "Conectate a tu PC con la GP-200 para editar el Ecualizador Global.": [
      "Connect to your PC with the GP-200 to edit the Global EQ.",
      "Conecte-se ao seu PC com a GP-200 para editar o Equalizador Global.",
    ],
    "Conectate a tu PC con la GP-200 para leer la configuración global.": [
      "Connect to your PC with the GP-200 to read global settings.",
      "Conecte-se ao seu PC com a GP-200 para ler a configuração global.",
    ],
    "Conectate a tu PC con la GP-200 para usar la caja de ritmos.": [
      "Connect to your PC with the GP-200 to use the drum machine.",
      "Conecte-se ao seu PC com a GP-200 para usar a bateria eletrônica.",
    ],
    "Conectate a tu PC para usar ritmos": ["Connect to your PC to use drums", "Conecte-se ao PC para usar ritmos"],
    "Control desde tu Celular · Wi-Fi & Hotspot": ["Control from Your Phone · Wi-Fi & Hotspot", "Controle pelo Celular · Wi-Fi & Hotspot"],
    "Conectá tu Android a esta PC por el Wi-Fi de casa o creando una zona Wi-Fi privada (sin internet ni router).": [
      "Connect your Android phone to this PC over home Wi-Fi or a private Hotspot (no internet or router needed).",
      "Conecte seu Android a este PC pelo Wi-Fi de casa ou criando uma rede Wi-Fi privada (sem internet nem roteador).",
    ],
    "Control Móvil desactivado": ["Mobile Control disabled", "Controle Móvel desativado"],
    "Solo dispositivos en tu red local (Wi-Fi o Hotspot GP-200) con el PIN de 4 dígitos pueden conectarse.": [
      "Only devices on your local network (Wi-Fi or GP-200 Hotspot) can connect.",
      "Apenas dispositivos na sua rede local (Wi-Fi ou Hotspot GP-200) podem se conectar.",
    ],
    "Hotspot GP-200 (Sin Internet)": ["GP-200 Hotspot (No Internet)", "Hotspot GP-200 (Sem Internet)"],
    "ZONA WI-FI DIRECTA DESDE ESTA PC": ["DIRECT WI-FI HOTSPOT FROM THIS PC", "ZONA WI-FI DIRETA DESTE PC"],
    "URL EN TU RED LOCAL": ["URL ON YOUR LOCAL NETWORK", "URL NA SUA REDE LOCAL"],
    "NOMBRE DE RED (SSID)": ["NETWORK NAME (SSID)", "NOME DA REDE (SSID)"],
    "NOMBRE EN PANTALLA GP-200 (1–16 ASCII)": ["GP-200 DISPLAY NAME (1–16 ASCII)", "NOME NA TELA DA GP-200 (1–16 ASCII)"],
    "PIN DE ACCESO (4 DÍGITOS)": ["ACCESS PIN (4 DIGITS)", "PIN DE ACESSO (4 DÍGITOS)"],
    "CONTRASEÑA WI-FI (MÍN. 8 CARACTERES)": ["WI-FI PASSWORD (MIN. 8 CHARS)", "SENHA WI-FI (MÍN. 8 CARACTERES)"],
    "Activar Hotspot GP-200": ["Enable GP-200 Hotspot", "Ativar Hotspot GP-200"],
    "Descargar APK Android": ["Download Android APK", "Baixar APK Android"],
    "Bajar APK Android": ["Download Android APK", "Baixar APK Android"],
    "Abrí": ["Open", "Abra"],
    ", o escaneá el QR. También podés bajar el APK nativo:": [", or scan the QR. You can also download the native APK:", ", ou escaneie o QR. Você também pode baixar o APK nativo:"],
    "Escaneá este QR con la cámara de tu celular Android para unirte al Wi-Fi": ["Scan this QR with your phone camera to join Wi-Fi", "Escaneie este QR com a câmera do celular para entrar no Wi-Fi"],
    "sin internet": ["without internet", "sem internet"],
    "CÓMO USARLO EN VIVO SIN WI-FI NI INTERNET": ["HOW TO USE LIVE WITHOUT WI-FI OR INTERNET", "COMO USAR AO VIVO SEM WI-FI NEM INTERNET"],
    "acá arriba (tu PC emite su propia red Wi-Fi privada en": ["above (your PC creates its own private Wi-Fi network at", "acima (seu PC cria sua própria rede Wi-Fi privada em"],
    "Unite con tu celular escaneando el QR Wi-Fi (si tu teléfono pregunta, tocá": ["Join on your phone by scanning the Wi-Fi QR (if prompted, tap", "Conecte seu celular escaneando o QR Wi-Fi (se perguntar, toque"],
    "Mantener conexión sin internet": ["Keep connection without internet", "Manter conexão sem internet"],
    "en tu celular Android → tocá": ["on your phone → tap", "no seu celular → toque"],
    "· Conectá tu celular Android a": ["· Connect your phone to", "· Conecte seu celular a"],
    "y abrí": ["and open", "e abra"],
    "Copiar comando": ["Copy command", "Copiar comando"],
    "Copiar URL": ["Copy URL", "Copiar URL"],
    "Corré esto una sola vez en terminal para habilitar tanto tu Wi-Fi de casa como el Hotspot GP-200 (10.42.0.1) y el autodescubrimiento:": [
      "Run this once in terminal to allow home Wi-Fi, GP-200 Hotspot (10.42.0.1), and auto-discovery:",
      "Execute isso uma única vez no terminal para liberar o Wi-Fi de casa, o Hotspot GP-200 (10.42.0.1) e a autodescoberta:",
    ],

    // Controls / EXP / Quick Knobs instructions
    "Tocá cualquier footswitch CTRL 1–8 de la pedalera y después hacé clic en los pedales de abajo para asignarlos o quitarlos en vivo.": [
      "Click any CTRL 1–8 footswitch on the pedalboard, then click pedals below to assign or remove them live.",
      "Clique em qualquer footswitch CTRL 1–8 da pedaleira e depois clique nos pedais abaixo para atribuir ou remover ao vivo.",
    ],
    "Elegí el banco de expresión, probá el barrido del pedal y arrastrá las perillas MIN (talón) y MAX (punta) en tiempo real.": [
      "Pick the expression bank, test the pedal sweep, and drag MIN (heel) and MAX (toe) knobs in real time.",
      "Escolha o banco de expressão, teste o curso do pedal e arraste os knobs MIN (calcanhar) e MAX (ponta) em tempo real.",
    ],
    "Tocá una de las 3 perillas físicas bajo la pantalla de la GP-200 y elegí el bloque y parámetro que va a controlar.": [
      "Click one of the 3 physical knobs under the GP-200 screen and choose which block & parameter it controls.",
      "Clique em um dos 3 knobs físicos abaixo da tela da GP-200 e escolha o bloco e parâmetro que ele controla.",
    ],
    "Mové el barrido para ver el valor exacto en cada destino": ["Move the sweep to preview the exact value on each target", "Mova o pedal para ver o valor exato em cada destino"],

    // Tooltips, Placeholders & Buttons
    "Funciona 100% local por USB sin necesidad de internet": ["Works 100% locally over USB with no internet required", "Funciona 100% local por USB sem precisar de internet"],
    "Editor & Escenas": ["Editor & Scenes", "Editor & Cenas"],
    "Global & Footswitches": ["Global & Footswitches", "Global & Footswitches"],
    "Librería & Backups": ["Library & Backups", "Biblioteca & Backups"],
    "Cambiar tema visual del editor": ["Change visual theme", "Alterar tema visual do editor"],
    "Personalizar modo oscuro, estilo Glass, colores, perillas e íconos": ["Customize dark/light mode, Glass colors, knobs & pedals", "Personalizar modo escuro/claro, cores Glass, knobs e pedais"],
    "Releer estado desde la pedalera": ["Reload state from pedalboard", "Recarregar estado da pedaleira"],
    "Escuchá este borrador en vivo en tu GP-200 sin borrar ningún slot": ["Audition this draft live on your GP-200 without overwriting any slot", "Teste este rascunho ao vivo na GP-200 sem apagar nenhum slot"],
    "Elegir preset de la GP-200": ["Choose GP-200 preset", "Escolher preset da GP-200"],
    "Leer los 256 nombres reales desde la GP-200 y guardarlos en caché": ["Read all 256 real preset names from GP-200 and cache them", "Ler todos os 256 nomes reais da GP-200 e salvar em cache"],
    "Enter para aplicar": ["Press Enter to apply", "Pressione Enter para aplicar"],
    "Copiar tono actual al otro banco": ["Copy current tone to the other bank", "Copiar timbre atual para o outro banco"],
    "Descargar preset .prst": ["Download .prst preset", "Baixar preset .prst"],
    "Exportar las 4 escenas (.gpscene)": ["Export all 4 scenes (.gpscene)", "Exportar as 4 cenas (.gpscene)"],
    "Restaurar .gpscene": ["Restore .gpscene", "Restaurar .gpscene"],
    "Ajuste rápido de Entrada (Input Level / Mode / USB Rec)": ["Quick Input settings (Input Level / Mode / USB Rec)", "Ajuste rápido de Entrada (Input Level / Mode / USB Rec)"],
    "Ajuste rápido de Salida (Master Vol / Preset Vol / No CAB / USB Monitor)": ["Quick Output settings (Master Vol / Preset Vol / No CAB / USB Monitor)", "Ajuste rápido de Saída (Master Vol / Preset Vol / No CAB / USB Monitor)"],
    "Click para cambiar familia del bloque": ["Click to change block family", "Clique para mudar a família do bloco"],
    "Click para cambiar el modelo / algoritmo": ["Click to change model / algorithm", "Clique para mudar o modelo / algoritmo"],
    "Copiar este bloque y sus perillas": ["Copy this block and its knobs", "Copiar este bloco e seus knobs"],
    "Pegar bloque copiado aquí": ["Paste copied block here", "Colar bloco copiado aqui"],
    "Mostrar u ocultar ficha técnica y emulación": ["Show or hide gear tech sheet", "Mostrar ou ocultar ficha técnica e emulação"],
    "Click en el pedal para activar / bypass en vivo": ["Click pedal to toggle active / bypass live", "Clique no pedal para ativar / bypass ao vivo"],
    "Cambiar conexión (Wi-Fi / Hotspot / USB GP-200 / Offline)": ["Switch connection (Wi-Fi / Hotspot / USB GP-200 / Offline)", "Mudar conexão (Wi-Fi / Hotspot / USB GP-200 / Offline)"],
    "Modo Preset o Modo Escenas": ["Preset Mode or Scene Mode", "Modo Preset ou Modo Cenas"],
    "Familia del bloque": ["Block family", "Família do bloco"],
    "Mover bloque a la izquierda": ["Move block left", "Mover bloco para a esquerda"],
    "Mover bloque a la derecha": ["Move block right", "Mover bloco para a direita"],
    "Buscar CC o función (ej: tuner, looper, volume)...": ["Search CC or function (e.g. tuner, looper, volume)...", "Buscar CC ou função (ex: tuner, looper, volume)..."],
    "Buscar ampli, pedal o cabina en TONE3000...": ["Search amp, pedal or cab on TONE3000...", "Buscar ampli, pedal ou gabinete no TONE3000..."],
    "Buscar preset offline...": ["Search offline preset...", "Buscar preset offline..."],
    "Buscar en mis presets offline...": ["Search my offline presets...", "Buscar nos meus presets offline..."],
    "Buscar modelo o efecto...": ["Search model or effect...", "Buscar modelo ou efeito..."],
    "Ir a preset (01A–64D), bloque o efecto...": ["Jump to preset (01A–64D), block or effect...", "Ir para preset (01A–64D), bloco ou efeito..."],
    "Actualizar lista": ["Refresh list", "Atualizar lista"],
    "Volver a los valores por defecto": ["Restore factory defaults", "Restaurar padrões de fábrica"],
    "Actualizar redes e IPs": ["Refresh networks & IPs", "Atualizar redes e IPs"],
    "Generar un nuevo PIN de 4 dígitos": ["Generate a new 4-digit PIN", "Gerar um novo PIN de 4 dígitos"],

    // Dynamic toasts, confirms & empty states
    "Apariencia restablecida a fábrica": ["Appearance reset to defaults", "Aparência restaurada de fábrica"],
    "App actualizada automáticamente ✓": ["App updated automatically ✓", "App atualizado automaticamente ✓"],
    "Biblioteca offline vacía": ["Offline library is empty", "Biblioteca offline vazia"],
    "Cadena en bypass": ["Chain bypassed", "Cadeia em bypass"],
    "Conectá la GP-200 para ajustar el nivel de entrada global.": ["Connect GP-200 to adjust global input level.", "Conecte a GP-200 para ajustar o nível de entrada global."],
    "Descargando GP200-Mod-Studio.apk...": ["Downloading Live Studio Android APK...", "Baixando APK do Live Studio Android..."],
    "Descargando GP200-Studio-Offline.html...": ["Downloading offline editor HTML...", "Baixando editor offline HTML..."],
    "Disponible desde el APK de Android": ["Available in the Android APK", "Disponível no APK do Android"],
    "Disponible en el APK nativo de Android": ["Available in the native Android APK", "Disponível no APK nativo do Android"],
    "Elegí un archivo .bin o .zip": ["Choose a .bin or .zip file", "Escolha um arquivo .bin ou .zip"],
    "Elegí un archivo .nam primero": ["Choose a .nam file first", "Escolha um arquivo .nam primeiro"],
    "Elegí un archivo .wav primero": ["Choose a .wav file first", "Escolha um arquivo .wav primeiro"],
    "Eliminado del teléfono": ["Deleted from phone", "Removido do celular"],
    "Error en autorización de TONE3000": ["TONE3000 authorization error", "Erro na autorização do TONE3000"],
    "Error leyendo configuración global:": ["Error reading global settings:", "Erro ao ler configuração global:"],
    "Escenas .gpscene restauradas. Recordá Guardar en GP-200.": [".gpscene scenes restored. Remember to Save to GP-200.", "Cenas .gpscene restauradas. Lembre de Salvar na GP-200."],
    "Escribí el nuevo nombre (1–16 caracteres)": ["Enter the new name (1–16 chars)", "Digite o novo nome (1–16 caracteres)"],
    "Escribí qué ampli o pedal querés buscar": ["Type the amp or pedal you want to search", "Digite qual ampli ou pedal deseja buscar"],
    "Escribí un nombre (1–16 caracteres)": ["Enter a name (1–16 chars)", "Digite um nome (1–16 caracteres)"],
    "Este algoritmo no expone parámetros asignables.": ["This algorithm exposes no assignable parameters.", "Este algoritmo não possui parâmetros atribuíveis."],
    "Este tono no trae modelos Architecture 2 publicados en el feed.": ["This tone has no Architecture 2 models published in the feed.", "Este timbre não possui modelos Architecture 2 publicados no feed."],
    "Falta 1 toque para Modo Desarrollador...": ["1 more tap for Developer Mode...", "Falta 1 toque para o Modo Desenvolvedor..."],
    "Faltan 2 toques para Modo Desarrollador...": ["2 more taps for Developer Mode...", "Faltam 2 toques para o Modo Desenvolvedor..."],
    "GP-200 no detectada · Modo Offline Studio listo para crear o editar presets": [
      "GP-200 not detected · Offline Studio ready to create or edit presets",
      "GP-200 não detectada · Modo Offline Studio pronto para criar ou editar presets",
    ],
    "Global EQ en plano (0 dB)": ["Global EQ set flat (0 dB)", "Global EQ zerado (0 dB)"],
    "Global actualizado": ["Global settings refreshed", "Global atualizado"],
    "JSON inválido": ["Invalid JSON file", "JSON inválido"],
    "La conexión directa por cable USB-C a la GP-200 está disponible en el APK nativo de Android.": [
      "Direct USB-C cable connection to GP-200 is available in the native Android APK.",
      "A conexão direta via cabo USB-C na GP-200 está disponível no APK nativo do Android.",
    ],
    "Leyendo 32 presets desde la GP-200...": ["Reading 32 presets from GP-200...", "Lendo 32 presets da GP-200..."],
    "Leyendo los 256 nombres de presets desde la GP-200 (~8 s)...": ["Reading all 256 preset names from GP-200 (~8 s)...", "Lendo os 256 nomes de presets da GP-200 (~8 s)..."],
    "Leyendo niveles desde la GP-200...": ["Reading levels from GP-200...", "Lendo níveis da GP-200..."],
    "Modo Escenas activado": ["Scene Mode enabled", "Modo Cenas ativado"],
    "Modo Offline activo · Editá y guardá sin PC": ["Offline Mode active · Edit & save without PC", "Modo Offline ativo · Edite e salve sem PC"],
    "Modo de footswitches actualizado": ["Footswitch mode updated", "Modo de footswitches atualizado"],
    "Ninguna pedalera USB-MIDI detectada todavía. Conectá el cable USB-C OTG a la GP-200 y tocá": [
      "No USB-MIDI pedalboard detected yet. Plug a USB-C OTG cable to your GP-200 and tap",
      "Nenhuma pedaleira USB-MIDI detectada ainda. Conecte o cabo USB-C OTG na GP-200 e toque",
    ],
    "No aparecieron resultados. Verificá si conectaste tu cuenta TONE3000 en la PC.": [
      "No results found. Make sure your TONE3000 account is connected on your PC.",
      "Nenhum resultado encontrado. Verifique se sua conta TONE3000 está conectada no PC.",
    ],
    "No hay .prst en tu carpeta offline de la PC.": ["No .prst files found in your PC offline folder.", "Não há arquivos .prst na pasta offline do seu PC."],
    "No hay presets para sincronizar": ["No presets to sync", "Não há presets para sincronizar"],
    "No se detectó PC automáticamente. Verificá que estés en el mismo Wi-Fi o Hotspot.": [
      "PC not detected automatically. Make sure you are on the same Wi-Fi or Hotspot.",
      "PC não detectado automaticamente. Verifique se está no mesmo Wi-Fi ou Hotspot.",
    ],
    "Nombre / Vol / BPM aplicados": ["Name / Vol / BPM applied", "Nome / Vol / BPM aplicados"],
    "Nombre / Vol / BPM aplicados en vivo": ["Name / Vol / BPM applied live", "Nome / Vol / BPM aplicados ao vivo"],
    "Nuevo PIN generado": ["New PIN generated", "Novo PIN gerado"],
    "Preset nuevo listo": ["New preset ready", "Novo preset pronto"],
    "Probá buscando por nombre, ampli o tipo de efecto (ej: AMP, DLY, RVB).": [
      "Try searching by name, amp or effect type (e.g. AMP, DLY, RVB).",
      "Tente buscar por nome, ampli ou tipo de efeito (ex: AMP, DLY, RVB).",
    ],
    "Reseteando Global EQ a plano (0 dB)...": ["Resetting Global EQ to flat (0 dB)...", "Zerando Global EQ para plano (0 dB)..."],
    "Sin coincidencias": ["No matches", "Sem resultados"],
    "Sin interfaz de red activa (conectá Wi-Fi o Bluetooth PAN).": ["No active network interface (connect Wi-Fi or Hotspot).", "Sem interface de rede ativa (conecte Wi-Fi ou Hotspot)."],
    "Sin modelos publicados para este filtro. Probá desactivar \"Solo NAM A2 Lite\".": [
      "No models published for this filter. Try turning off \"NAM A2 Lite Only\".",
      "Sem modelos publicados para este filtro. Tente desativar \"Apenas NAM A2 Lite\".",
    ],
    "Sin parámetros globales adicionales.": ["No additional global parameters.", "Sem parâmetros globais adicionais."],
    "Sin patchers descargados todavía. Buscá actualizaciones arriba para bajar el último Custom0.7.x.html.": [
      "No patchers downloaded yet. Check updates above to download the latest Custom0.7.x.html.",
      "Nenhum patcher baixado ainda. Busque atualizações acima para baixar o último Custom0.7.x.html.",
    ],
    "TAP Tempo · seguí marcando el pulso...": ["TAP Tempo · keep tapping the beat...", "TAP Tempo · continue marcando o pulso..."],
    "Todavía no tenés presets offline": ["You have no offline presets yet", "Você ainda não tem presets offline"],
    "Volviste al modo en vivo con GP-200": ["Back to live mode with GP-200", "Você voltou ao modo ao vivo com a GP-200"],
    "¿Restablecer esta plantilla de Footswitches a fábrica? (Se guarda backup previo automático)": [
      "Reset this Footswitch template to factory defaults? (An automatic backup is saved first)",
      "Restaurar este modelo de Footswitches para fábrica? (Um backup automático é salvo antes)",
    ],
    "— OFF (Sin asignar) —": ["— OFF (Unassigned) —", "— OFF (Não atribuído) —"],
    "✓ Valeton GP-200 conectada automáticamente": ["✓ Valeton GP-200 connected automatically", "✓ Valeton GP-200 conectada automaticamente"],
    ", cloná tu sonido actual o importá un archivo": [", clone your current tone or import a file", ", clone seu timbre atual ou importe um arquivo"],
    ". Esta captura se convertirá automáticamente a": [". This capture will automatically convert to", ". Esta captura será convertida automaticamente para"],
    "para editar aunque la GP-200 no esté enchufada.": ["to edit even when the GP-200 is not plugged in.", "para editar mesmo sem a GP-200 conectada."],
    "⚠ El bloque": ["⚠ Block", "⚠ O bloco"],
    "Español": ["Español", "Español"],
    "Bloque CAB · Slots IR (01–20)": ["CAB Block · IR Slots (01–20)", "Bloco CAB · Slots IR (01–20)"],
    "Bloque NAM (Slots 01–32)": ["NAM Block (Slots 01–32)", "Bloco NAM (Slots 01–32)"],
    "Bloque AMP · SnapTone (1–5)": ["AMP Block · SnapTone (1–5)", "Bloco AMP · SnapTone (1–5)"],
    "Bloque DST · SnapTone (1–5)": ["DST Block · SnapTone (1–5)", "Bloco DST · SnapTone (1–5)"],
    "Compatible nativo NAM A2 Lite 48kHz.": ["Native NAM A2 Lite 48kHz compatible.", "Compatível nativo NAM A2 Lite 48kHz."],
    "Compatible nativo NAM A2 Lite 48kHz en tu GP-200.": ["Native NAM A2 Lite 48kHz compatible on your GP-200.", "Compatível nativo NAM A2 Lite 48kHz na sua GP-200."],
    "Captura de cabina / IR: solo se permite en el apartado de IRs.": ["Cab / IR capture: only allowed in the IR section.", "Captura de gabinete / IR: permitida apenas na seção de IRs."],
    "Captura de cabina / IR: solo se carga en el apartado de IRs.": ["Cab / IR capture: only loads into the IR section.", "Captura de gabinete / IR: só carrega na seção de IRs."],
    "Conversión automática a SnapTone.": ["Automatic SnapTone conversion.", "Conversão automática para SnapTone."],
    "El bloque NAM solo acepta NAM A2 Lite. Se convierte automáticamente a SnapTone.": [
      "The NAM block only accepts NAM A2 Lite. Automatically converts to SnapTone.",
      "O bloco NAM aceita apenas NAM A2 Lite. Converte automaticamente para SnapTone.",
    ],
    "Canal: Estable (main)": ["Channel: Stable (main)", "Canal: Estável (main)"],
    "Canal: Desarrollador (dev)": ["Channel: Developer (dev)", "Canal: Desenvolvedor (dev)"],
    "Consultando servidor OTA en la nube...": ["Checking cloud OTA server...", "Consultando servidor OTA na nuvem..."],
    "No se pudo leer version.json de la nube": ["Could not read cloud version.json", "Não foi possível ler version.json da nuvem"],
    "⚡ Modo Desarrollador activado (Canal DEV)": ["⚡ Developer Mode enabled (DEV channel)", "⚡ Modo Desenvolvedor ativado (Canal DEV)"],
    "✓ Modo Desarrollador desactivado (Canal Estable)": ["✓ Developer Mode disabled (Stable channel)", "✓ Modo Desenvolvedor desativado (Canal Estável)"],
    "Auto-actualización activada": ["Auto-update enabled", "Atualização automática ativada"],
    "Auto-actualización pausada": ["Auto-update paused", "Atualização automática pausada"],
    "Leyendo presets de la PC...": ["Reading presets from PC...", "Lendo presets do PC..."],
    "Descargando e instalando...": ["Downloading & installing...", "Baixando e instalando..."],
    "⬇ Instalar en GP-200": ["⬇ Install on GP-200", "⬇ Instalar na GP-200"],
    "⬇ Cargar": ["⬇ Load", "⬇ Carregar"],
  };

  // Build normalized lookup (lowercase trimmed Spanish -> entry)
  const EXACT = new Map();
  Object.entries(DICT).forEach(([es, pair]) => {
    EXACT.set(es.trim().toLowerCase(), { es, en: pair[0], pt: pair[1] });
  });

  const PREFIX_RE = /^([●○↺↻⬇⬆✕‹›+＋▶⧉✨🔍📂🎛️🎸⚡✓⚠🎨·\s]*)(.*?)(\s*[▾▴→←↗]?)$/;

  function translateString(raw, lang) {
    if (!raw || typeof raw !== "string") return raw;
    if (lang === "es") return raw;
    const idx = lang === "en" ? "en" : "pt";

    // Preserve surrounding whitespace
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    const core = raw.trim();
    if (!core) return raw;

    // 1. Direct exact match
    const hit = EXACT.get(core.toLowerCase());
    if (hit) return lead + hit[idx] + trail;

    // 2. Prefix/suffix symbol match (e.g. "● ACTIVO", "↺ Restablecer", "Ficha ▾")
    const pm = core.match(PREFIX_RE);
    if (pm && pm[2]) {
      const innerHit = EXACT.get(pm[2].trim().toLowerCase());
      if (innerHit) return lead + pm[1] + innerHit[idx] + pm[3] + trail;
    }

    // 3. Dynamic template & phrase patterns
    let out = core;
    if (lang === "en") {
      out = out
        .replace(/^PÁGINA (\d+) DE (\d+) · PERILLAS (\d+)[–-](\d+) DE (\d+)$/i, "PAGE $1 OF $2 · KNOBS $3–$4 OF $5")
        .replace(/^PÁG (\d+)\/(\d+)$/i, "PAGE $1/$2")
        .replace(/^PÁG (\d+)$/i, "PG $1")
        .replace(/^ESCENA ([A-D])$/i, "SCENE $1")
        .replace(/^Escena ([A-D])$/i, "Scene $1")
        .replace(/^Slot físico (\S+) · Arrastrá perillas · Doble click = Reset$/i, "Physical slot $1 · Drag knobs · Double-click = Reset")
        .replace(/^Margen libre:\s*/i, "Headroom: ")
        .replace(/^Capturar sonido actual en Escena ([A-D])$/i, "Capture current tone to Scene $1")
        .replace(/^Versión instalada:\s*/i, "Installed version: ")
        .replace(/^Actualizaciones automáticas/i, "Automatic updates")
        .replace(/^Guardado en GP-200/i, "Saved to GP-200")
        .replace(/^Guardado en PC:\s*/i, "Saved on PC: ")
        .replace(/^Clonado:\s*/i, "Cloned: ")
        .replace(/^Traído:\s*/i, "Pulled: ")
        .replace(/^Exportados (\d+) presets? \((\.json)\)$/i, "Exported $1 preset(s) ($2)")
        .replace(/^Importados (\d+) preset\(s\)$/i, "Imported $1 preset(s)")
        .replace(/^Nueva v(\S+) \(build (\d+) > (\d+)\) · Descargando APK\.\.\.$/i, "New v$1 (build $2 > $3) · Downloading APK...")
        .replace(/^✓ Al día: v(\S+) \(build (\d+) · nube (\d+) en (\S+)\)\.$/i, "✓ Up to date: v$1 (build $2 · cloud $3 on $4).")
        .replace(/^Error consultando nube:\s*/i, "Cloud check error: ")
        .replace(/^Descargando y cargando en (.+)\.\.\.$/i, "Downloading & loading into $1...")
        .replace(/^✓ Listo '(.+)' en (.+)!$/i, "✓ Ready '$1' in $2!")
        .replace(/^✓ Instalado en (.+): (.+)$/i, "✓ Installed in $1: $2")
        .replace(/^Cargando capturas de "(.+)"\.\.\.$/i, "Loading captures for \"$1\"...")
        .replace(/^Cargando\.\.\./i, "Loading...")
        .replace(/^(\d+) presets?$/i, "$1 presets");
    } else if (lang === "pt") {
      out = out
        .replace(/^PÁGINA (\d+) DE (\d+) · PERILLAS (\d+)[–-](\d+) DE (\d+)$/i, "PÁGINA $1 DE $2 · KNOBS $3–$4 DE $5")
        .replace(/^PÁG (\d+)\/(\d+)$/i, "PÁG $1/$2")
        .replace(/^ESCENA ([A-D])$/i, "CENA $1")
        .replace(/^Escena ([A-D])$/i, "Cena $1")
        .replace(/^Slot físico (\S+) · Arrastrá perillas · Doble click = Reset$/i, "Slot físico $1 · Arraste knobs · Duplo clique = Reset")
        .replace(/^Margen libre:\s*/i, "Margem livre: ")
        .replace(/^Capturar sonido actual en Escena ([A-D])$/i, "Capturar timbre atual na Cena $1")
        .replace(/^Versión instalada:\s*/i, "Versão instalada: ")
        .replace(/^Actualizaciones automáticas/i, "Atualizações automáticas")
        .replace(/^Guardado en GP-200/i, "Salvo na GP-200")
        .replace(/^Guardado en PC:\s*/i, "Salvo no PC: ")
        .replace(/^Clonado:\s*/i, "Clonado: ")
        .replace(/^Traído:\s*/i, "Importado: ")
        .replace(/^Exportados (\d+) presets? \((\.json)\)$/i, "Exportados $1 preset(s) ($2)")
        .replace(/^Importados (\d+) preset\(s\)$/i, "Importados $1 preset(s)")
        .replace(/^Nueva v(\S+) \(build (\d+) > (\d+)\) · Descargando APK\.\.\.$/i, "Nova v$1 (build $2 > $3) · Baixando APK...")
        .replace(/^✓ Al día: v(\S+) \(build (\d+) · nube (\d+) en (\S+)\)\.$/i, "✓ Atualizado: v$1 (build $2 · nuvem $3 em $4).")
        .replace(/^Error consultando nube:\s*/i, "Erro ao consultar nuvem: ")
        .replace(/^Descargando y cargando en (.+)\.\.\.$/i, "Baixando e carregando em $1...")
        .replace(/^✓ Listo '(.+)' en (.+)!$/i, "✓ Pronto '$1' em $2!")
        .replace(/^✓ Instalado en (.+): (.+)$/i, "✓ Instalado em $1: $2")
        .replace(/^Cargando capturas de "(.+)"\.\.\.$/i, "Carregando capturas de \"$1\"...")
        .replace(/^Cargando\.\.\./i, "Carregando...");
    }
    return out !== core ? (lead + out + trail) : raw;
  }

  const origText = new WeakMap();
  const origAttr = new WeakMap();
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "SVG", "PATH", "TEXT"]);
  const SKIP_SEL = ".block-model-btn, .mblock-model, #inspTitle, #mName, #presetNameInput, #mOffNameInput";

  let currentLang = localStorage.getItem(LANG_KEY) || "es";
  if (!["es", "en", "pt"].includes(currentLang)) currentLang = "es";
  let applying = false;

  function shouldSkipEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.closest && el.closest(SKIP_SEL)) return true;
    return false;
  }

  const ATTRS = ["placeholder", "title", "aria-label", "data-tip"];

  function processNode(root, lang) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || shouldSkipEl(parent)) continue;
      if (!origText.has(node)) {
        origText.set(node, node.nodeValue);
      }
      const base = origText.get(node);
      const next = lang === "es" ? base : translateString(base, lang);
      if (node.nodeValue !== next) node.nodeValue = next;
    }

    if (root.querySelectorAll) {
      root.querySelectorAll("[placeholder], [title], [aria-label], [data-tip]").forEach((el) => {
        if (shouldSkipEl(el)) return;
        let rec = origAttr.get(el);
        if (!rec) {
          rec = {};
          ATTRS.forEach((a) => { rec[a] = el.getAttribute(a); });
          origAttr.set(el, rec);
        }
        ATTRS.forEach((a) => {
          if (rec[a] != null) {
            const nv = lang === "es" ? rec[a] : translateString(rec[a], lang);
            if (el.getAttribute(a) !== nv) el.setAttribute(a, nv);
          }
        });
      });
    }
  }

  function applyGlobalLang(lang) {
    const code = ["es", "en", "pt"].includes(lang) ? lang : "es";
    currentLang = code;
    document.documentElement.lang = code;
    try { localStorage.setItem(LANG_KEY, code); } catch (_) {}
    applying = true;
    try {
      if (document.body) processNode(document.body, code);
    } finally {
      applying = false;
    }
  }

  let _moTimer = null;
  const observer = new MutationObserver((mutations) => {
    if (applying) return;
    for (const m of mutations) {
      if (m.type === "characterData" && m.target) {
        origText.set(m.target, m.target.nodeValue);
      } else if (m.type === "attributes" && m.target && m.attributeName) {
        const rec = origAttr.get(m.target) || {};
        rec[m.attributeName] = m.target.getAttribute(m.attributeName);
        origAttr.set(m.target, rec);
      }
    }
    if (currentLang === "es") return;
    clearTimeout(_moTimer);
    _moTimer = setTimeout(() => {
      if (applying || currentLang === "es") return;
      applying = true;
      try {
        if (document.body) processNode(document.body, currentLang);
      } finally {
        applying = false;
      }
    }, 40);
  });

  function startObserver() {
    if (!document.body) return;
    applyGlobalLang(currentLang);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }

  window.LiveStudioI18n = {
    apply: applyGlobalLang,
    getLang: () => currentLang,
    t: (s) => translateString(s, currentLang),
  };
})();
