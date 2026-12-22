/**
 * Centralized translation strings.
 * Runtime: `i18n(key, locale)` returns localized string or English fallback.
 *
 * Baseline notes:
 * - English is the source baseline and default locale.
 * - Existing Italian copy is preserved exactly where it already appeared in code.
 */

export const DEFAULT_LOCALE = 'en';
export const supportedLocales = ['en', 'it', 'pt'];
export const localeNames = {
   en: 'English',
   it: 'Italiano',
   pt: 'Português',
};

export const localeFlags = {
   en: '🇬🇧',
   it: '🇮🇹',
   pt: '🇵🇹',
};

export const LOCALE_STORAGE_KEY = 'ghostmaxxing-locale';

export const messages = {
   tool_guide: {
      en: "Read the guide ↗",
      it: "Leggi la guida ↗",
      pt: "Leia o guia ↗",
   },
   transfer_intro: {
      en: "Use two photos of the same face with similar pose and lighting. Processing stays in this browser.",
      it: "Usa due foto dello stesso volto con posa e luce simili. Le immagini vengono elaborate in questo browser.",
      pt: "Use duas fotos do mesmo rosto com pose e iluminação semelhantes. O processamento é feito neste navegador.",
   },
   transfer_clean: {
      en: "Clean photo",
      it: "Foto pulita",
      pt: "Foto sem maquiagem",
   },
   transfer_painted: {
      en: "Painted photo",
      it: "Foto pitturata",
      pt: "Foto com maquiagem",
   },
   transfer_save: {
      en: "Save clean face to Lab",
      it: "Salva il volto pulito nel Lab",
      pt: "Salvar rosto sem maquiagem no Lab",
   },
   transfer_preview: {
      en: "Ghostyle preview",
      it: "Anteprima Ghostyle",
      pt: "Prévia do Ghostyle",
   },
   transfer_target: {
      en: "Try another face (optional)",
      it: "Prova su un altro volto (facoltativo)",
      pt: "Testar em outro rosto (opcional)",
   },
   transfer_remove_target: {
      en: "Remove",
      it: "Rimuovi",
      pt: "Remover",
   },
   transfer_sensitivity: {
      en: "Sensitivity",
      it: "Sensibilità",
      pt: "Sensibilidade",
   },
   transfer_download: {
      en: "Download Ghostyle .json",
      it: "Scarica Ghostyle .json",
      pt: "Baixar Ghostyle .json",
   },
   transfer_start: {
      en: "Choose a clean photo and a painted photo.",
      it: "Scegli una foto pulita e una foto pitturata.",
      pt: "Escolha uma foto sem maquiagem e outra com maquiagem.",
   },
   transfer_reading_photo: {
      en: "Reading photo and detecting the face…",
      it: "Lettura della foto e rilevamento del volto…",
      pt: "Lendo a foto e detectando o rosto…",
   },
   transfer_reading_pair: {
      en: "Waiting for face detection in both photos…",
      it: "Rilevamento dei volti nelle due foto…",
      pt: "Aguardando a detecção do rosto nas duas fotos…",
   },
   transfer_extracting: {
      en: "Finding the paint…",
      it: "Ricerca del trucco…",
      pt: "Procurando a maquiagem…",
   },
   transfer_bad_photo: {
      en: "Could not open this image. Choose another photo.",
      it: "Impossibile aprire questa immagine. Scegli un’altra foto.",
      pt: "Não foi possível abrir esta imagem. Escolha outra foto.",
   },
   transfer_mesh_error: {
      en: "Could not load or run the face mesh. Select the photo again to retry.",
      it: "Impossibile avviare la mesh del volto. Seleziona di nuovo la foto per riprovare.",
      pt: "Não foi possível executar a malha facial. Selecione a foto novamente para tentar de novo.",
   },
   transfer_many_faces: {
      en: "More than one face detected. Choose a photo with one face.",
      it: "Rilevato più di un volto. Scegli una foto con un solo volto.",
      pt: "Mais de um rosto detectado. Escolha uma foto com apenas um rosto.",
   },
   transfer_no_face: {
      en: "No face detected. Try a clearer, more frontal photo.",
      it: "Nessun volto rilevato. Prova con una foto più nitida e frontale.",
      pt: "Nenhum rosto detectado. Tente usar uma foto mais nítida e frontal.",
   },
   transfer_check_photos: {
      en: "Check the messages under the source photos.",
      it: "Controlla i messaggi sotto le foto di partenza.",
      pt: "Confira as mensagens abaixo das fotos de origem.",
   },
   transfer_no_coverage: {
      en: "The two face meshes have no comparable areas.",
      it: "Le due mesh non hanno aree confrontabili.",
      pt: "As duas malhas faciais não têm áreas comparáveis.",
   },
   transfer_no_pattern: {
      en: "No paint found at this sensitivity.",
      it: "Nessun trucco trovato a questa sensibilità.",
      pt: "Nenhuma maquiagem encontrada com esta sensibilidade.",
   },
   transfer_ready: {
      en: "Colours: {colours}. Areas: {count}. The Ghostyle is ready.",
      it: "Colori: {colours}. Aree: {count}. Il Ghostyle è pronto.",
      pt: "Cores: {colours}. Áreas: {count}. O Ghostyle está pronto.",
   },
   transfer_all_removed: {
      en: "All colours are removed. Put back one colour or more.",
      it: "Tutti i colori sono rimossi. Rimetti almeno un colore.",
      pt: "Todas as cores foram removidas. Recoloque pelo menos uma cor.",
   },
   transfer_same_position: {
      en: "No face found in this photo. The tool uses the face position of the clean photo. Check that the two photos have the same framing.",
      it: "Nessun volto trovato in questa foto. Lo strumento usa la posizione del volto della foto pulita. Controlla che le due foto abbiano la stessa inquadratura.",
      pt: "Nenhum rosto encontrado nesta foto. A ferramenta usa a posição do rosto da foto sem maquiagem. Confira se as duas fotos têm o mesmo enquadramento.",
   },
   transfer_flat: {
      en: "Ghostyle without a face",
      it: "Ghostyle senza volto",
      pt: "Ghostyle sem rosto",
   },
   transfer_light_ground: {
      en: "Light ground",
      it: "Fondo chiaro",
      pt: "Fundo claro",
   },
   transfer_colours: {
      en: "Colours",
      it: "Colori",
      pt: "Cores",
   },
   transfer_colours_hint: {
      en: "Select a colour to remove all its areas from the Ghostyle. Select it again to put it back.",
      it: "Seleziona un colore per rimuovere tutte le sue aree dal Ghostyle. Selezionalo di nuovo per rimetterlo.",
      pt: "Selecione uma cor para remover todas as suas áreas do Ghostyle. Selecione de novo para recolocá-la.",
   },
   transfer_restore_colours: {
      en: "Put back all colours",
      it: "Rimetti tutti i colori",
      pt: "Recolocar todas as cores",
   },
   transfer_colour_label: {
      en: "Colour {hex}, {share}% of the paint",
      it: "Colore {hex}, {share}% del trucco",
      pt: "Cor {hex}, {share}% da maquiagem",
   },
   transfer_extract_error: {
      en: "Could not generate the Ghostyle.",
      it: "Impossibile generare il Ghostyle.",
      pt: "Não foi possível gerar o Ghostyle.",
   },
   transfer_reference_empty: {
      en: "No Lab references saved.",
      it: "Nessun riferimento salvato nel Lab.",
      pt: "Nenhuma referência salva no Lab.",
   },
   transfer_reference_unavailable: {
      en: "Lab face descriptor unavailable.",
      it: "Descrittore del volto per il Lab non disponibile.",
      pt: "Descritor facial do Lab indisponível.",
   },
   transfer_reference_matched: {
      en: "Lab match #{id} · distance {distance}",
      it: "Corrispondenza Lab #{id} · distanza {distance}",
      pt: "Correspondência no Lab #{id} · distância {distance}",
   },
   transfer_reference_near: {
      en: "Near Lab reference #{id} · distance {distance}",
      it: "Vicino al riferimento Lab #{id} · distanza {distance}",
      pt: "Próximo da referência do Lab #{id} · distância {distance}",
   },
   transfer_reference_far: {
      en: "Closest Lab reference #{id} · no match ({distance})",
      it: "Riferimento Lab più vicino #{id} · nessuna corrispondenza ({distance})",
      pt: "Referência mais próxima do Lab #{id} · sem correspondência ({distance})",
   },
   transfer_reference_absent: {
      en: "Lab face descriptor unavailable.",
      it: "Descrittore del volto per il Lab non disponibile.",
      pt: "Descritor facial do Lab indisponível.",
   },
   player_desktop_code: {
      en: "The JSON editor is available on desktop only.",
      it: "L'editor JSON è previsto solo per desktop.",
      pt: "O editor JSON está disponível apenas no computador.",
   },
   player_snapshot_ghostyle: {
      en: "Ghostyle {name}",
      it: "Ghostyle {name}",
      pt: "Ghostyle {name}",
   },
   lab_copy_snapshot: {
      en: "Copy image",
      it: "Copia immagine",
      pt: "Copiar imagem",
   },
   lab_snapshot_measurement: {
      en: "Distance {distance} / threshold {threshold}",
      it: "Distanza {distance} / soglia {threshold}",
      pt: "Distância {distance} / limiar {threshold}",
   },
   lab_snapshot_copied: {
      en: "Image copied",
      it: "Immagine copiata",
      pt: "Imagem copiada",
   },
   lab_snapshot_shared: {
      en: "Image shared",
      it: "Immagine condivisa",
      pt: "Imagem compartilhada",
   },
   lab_snapshot_downloaded: {
      en: "Image downloaded",
      it: "Immagine scaricata",
      pt: "Imagem baixada",
   },
   lab_snapshot_error: {
      en: "Could not copy or export the image.",
      it: "Impossibile copiare o esportare l’immagine.",
      pt: "Não foi possível copiar ou exportar a imagem.",
   },
   player_none: {
      en: "No Ghostyle",
      it: "Nessun Ghostyle",
      pt: "Sem Ghostyle",
   },
   player_show_code: {
      en: "Show JSON",
      it: "Mostra JSON",
      pt: "Mostrar JSON",
   },
   player_hide_code: {
      en: "Hide JSON",
      it: "Nascondi JSON",
      pt: "Ocultar JSON",
   },
   player_indent: {
      en: "Format",
      it: "Formatta",
      pt: "Formatar",
   },
   player_download: {
      en: "Download .json",
      it: "Scarica .json",
      pt: "Baixar .json",
   },
   player_editor_label: {
      en: "Ghostyle JSON",
      it: "JSON del Ghostyle",
      pt: "JSON do Ghostyle",
   },
   player_apply: {
      en: "Reload",
      it: "Ricarica",
      pt: "Recarregar",
   },
   player_pending: {
      en: "Reload to apply your changes.",
      it: "Ricarica per applicare le modifiche.",
      pt: "Recarregue para aplicar as alterações.",
   },
   player_applied: {
      en: "Ghostyle applied",
      it: "Ghostyle applicato",
      pt: "Ghostyle aplicado",
   },
   player_brush: {
      en: "Brush",
      it: "Pennello",
      pt: "Pincel",
   },
   player_color: {
      en: "Color",
      it: "Colore",
      pt: "Cor",
   },
   player_size: {
      en: "Size",
      it: "Dimensione",
      pt: "Tamanho",
   },
   player_opacity: {
      en: "Opacity",
      it: "Opacità",
      pt: "Opacidade",
   },
   player_undo: {
      en: "Undo",
      it: "Annulla",
      pt: "Desfazer",
   },
   player_clear: {
      en: "Clear",
      it: "Cancella",
      pt: "Limpar",
   },
   player_bake: {
      en: "Bake to JSON",
      it: "Crea JSON",
      pt: "Converter em JSON",
   },
   player_clips: {
      en: "Clips",
      it: "Clip",
      pt: "Clipes",
   },
   player_record: {
      en: "Record 2s",
      it: "Registra 2 s",
      pt: "Gravar 2 s",
   },
   player_tracking_error: {
      en: "2D face tracking unavailable.",
      it: "Tracciamento 2D del volto non disponibile.",
      pt: "Rastreamento facial 2D indisponível.",
   },
   lab_home: {
      en: "Home",
      it: "Home",
      pt: "Início",
   },
   lab_recognition: {
      en: "Face recognition",
      it: "Riconoscimento del volto",
      pt: "Reconhecimento facial",
   },
   lab_history_label: {
      en: "Last 8 seconds of recognition",
      it: "Ultimi 8 secondi di riconoscimento",
      pt: "Últimos 8 segundos de reconhecimento",
   },
   lab_match_recognised: {
      en: "Recognised",
      it: "Riconosciuto",
      pt: "Reconhecido",
   },
   lab_match_near: {
      en: "Near threshold",
      it: "Vicino alla soglia",
      pt: "Perto do limiar",
   },
   lab_match_far: {
      en: "Above threshold",
      it: "Oltre la soglia",
      pt: "Acima do limiar",
   },
   lab_record: {
      en: "Record 1s",
      it: "Registra 1 s",
      pt: "Gravar 1 s",
   },
   lab_record_first: {
      en: "Record a clip to preview it here.",
      it: "Registra una clip per vederla qui.",
      pt: "Grave um clipe para visualizá-lo aqui.",
   },
   lab_clip_ready: {
      en: "Clip ready",
      it: "Clip pronta",
      pt: "Clipe pronto",
   },
   lab_copy_clip: {
      en: "Copy clip",
      it: "Copia clip",
      pt: "Copiar clipe",
   },
   lab_clip_copied: {
      en: "Clip copied",
      it: "Clip copiata",
      pt: "Clipe copiado",
   },
   lab_clip_shared: {
      en: "Clip shared",
      it: "Clip condivisa",
      pt: "Clipe compartilhado",
   },
   lab_clip_downloaded: {
      en: "Clip downloaded",
      it: "Clip scaricata",
      pt: "Clipe baixado",
   },
   lab_clip_error: {
      en: "Could not record or deliver the clip.",
      it: "Errore nella registrazione o nell’esportazione della clip.",
      pt: "Não foi possível gravar ou exportar o clipe.",
   },
   lab_overlays: {
      en: "Overlays",
      it: "Overlay",
      pt: "Sobreposições",
   },
   lab_mesh_error: {
      en: "3D overlay unavailable.",
      it: "Overlay 3D non disponibile.",
      pt: "Sobreposição 3D indisponível.",
   },
   lab_about: {
      en: "About",
      it: "Info",
      pt: "Sobre",
   },
   lab_about_docs: {
      en: "Documentation",
      it: "Documentazione",
      pt: "Documentação",
   },
   lab_about_tools: {
      en: "Tools",
      it: "Strumenti",
      pt: "Ferramentas",
   },
   lab_about_links: {
      en: "Latest links",
      it: "Ultimi link",
      pt: "Links recentes",
   },
   lab_about_code: {
      en: "Code",
      it: "Codice",
      pt: "Código",
   },
   lab_about_guide: {
      en: "Use the Makeup Lab",
      it: "Usare il Makeup Lab",
      pt: "Usar o Makeup Lab",
   },
   lab_about_recognition: {
      en: "How face recognition works",
      it: "Come funziona il riconoscimento facciale",
      pt: "Como funciona o reconhecimento facial",
   },
   lab_about_video: {
      en: "Video Analyser",
      it: "Video Analyser",
      pt: "Video Analyser",
   },
   lab_about_workshops: {
      en: "Ghòstati! workshop guide",
      it: "Guida ai workshop Ghòstati!",
      pt: "Guia de oficinas Ghòstati!",
   },
   lab_about_channels: {
      en: "Fediverse accounts and feeds",
      it: "Account e feed del Fediverso",
      pt: "Contas e feeds do Fediverso",
   },
   lab_faces_help: {
      en: "The camera is compared with these local references.",
      it: "Il volto in camera viene confrontato con questi riferimenti locali.",
      pt: "O rosto na câmera é comparado com estas referências locais.",
   },
   lab_faces_empty: {
      en: "No faces saved yet.",
      it: "Nessun volto salvato.",
      pt: "Nenhum rosto salvo.",
   },
   lab_face_saved: {
      en: "Face #{id} saved",
      it: "Volto #{id} salvato",
      pt: "Rosto #{id} salvo",
   },
   lab_saved_preview: {
      en: "Saved face #{id}",
      it: "Volto salvato #{id}",
      pt: "Rosto salvo #{id}",
   },
   lab_remove_face: {
      en: 'Delete',
      it: 'Elimina',
      pt: 'Excluir',
   },
   lab_delete_face: {
      en: "Delete face #{id}?",
      it: "Eliminare il volto #{id}?",
      pt: "Excluir o rosto #{id}?",
   },
   lab_face_storage_error: {
      en: "Could not update saved faces.",
      it: "Impossibile aggiornare i volti salvati.",
      pt: "Não foi possível atualizar os rostos salvos.",
   },
   lab_camera_error: {
      en: "Camera unavailable. Check your browser permissions.",
      it: "Webcam non disponibile. Controlla i permessi del browser.",
      pt: "Câmera indisponível. Verifique as permissões do navegador.",
   },
   lab_model_error: {
      en: "Face recognition unavailable.",
      it: "Riconoscimento facciale non disponibile.",
      pt: "Reconhecimento facial indisponível.",
   },
   lab_upload_consent: {
      en: "I consent to send this clip to the Ghostmaxxing server for storage, human moderation, possible public web/feed/ActivityPub publication after approval, and deletion by private receipt token.",
      it: "Acconsento all’invio di questa clip al server Ghostmaxxing per la conservazione, la moderazione umana, l’eventuale pubblicazione su web, feed e ActivityPub dopo l’approvazione e la rimozione tramite token privato.",
      pt: "Autorizo o envio deste clipe ao servidor Ghostmaxxing para armazenamento, moderação humana, possível publicação na web, em feeds e ActivityPub após aprovação e exclusão por token privado.",
   },
  status_initialising: {
      context: 'lab.html:30',
      it: 'inizializzazione…',
      en: 'initialising…',
      pt: 'iniciando…',
   },
   placeholder_loading_webcam: {
      context: 'lab.html:31',
      it: 'Caricamento modelli e richiesta della webcam…',
      en: 'Loading models and requesting the webcam…',
      pt: 'Carregando modelos e solicitando a webcam…',
   },
   diagnostic_preview_alt: {
      context: 'lab.html:33',
      it: 'anteprima diagnostica',
      en: 'diagnostic preview',
      pt: 'prévia de diagnóstico',
   },
   face_view_tablist_label: {
      context: 'lab.html:46',
      it: 'Cosa vedi sul volto',
      en: 'What you see on the face',
      pt: 'O que você vê no rosto',
   },
   nav_home_label: {
      context: 'lab.html:47',
      it: 'Home',
      en: 'Home',
      pt: 'Início',
   },
   view_camera: {
      context: 'lab.html:55',
      it: 'Camera',
      en: 'Camera',
      pt: 'Câmera',
   },
   view_2d_points: {
      context: 'lab.html:56',
      it: 'Punti 2D',
      en: '2D points',
      pt: 'Pontos 2D',
      notes: 'Glossary: 2D points.',
   },
   view_3d_mesh: {
      context: 'lab.html:57',
      it: 'Mesh 3D',
      en: '3D mesh',
      pt: 'Malha 3D',
      notes: 'Glossary: 3D mesh.',
   },
   save_your_face_status: {
      context: 'lab.html:63; lab-js/lab-ui.js:295',
      it: 'Salva il tuo volto',
      en: 'Save your face',
      pt: 'Salve seu rosto',
   },
   match_label: {
      context: 'lab.html:60',
      it: 'MATCH',
      en: 'MATCH',
      pt: 'MATCH',
      notes: 'Glossary: match.',
   },
   copy_to_clipboard_title: {
      context: 'lab.html:71',
      it: 'Copia negli appunti',
      en: 'Copy to clipboard',
      pt: 'Copiar para a área de transferência',
   },
   copy_button: {
      context: 'lab.html:73',
      it: 'Copia',
      en: 'Copy',
      pt: 'Copiar',
   },
   pinned_ghostyle_1_title: {
      context: 'lab.html:76',
      it: 'Ghostyle fissato 1',
      en: 'Pinned Ghostyle 1',
      pt: 'Ghostyle fixado 1',
      notes: 'Glossary: Ghostyle, pinned.',
   },
   pinned_ghostyle_2_title: {
      context: 'lab.html:80',
      it: 'Ghostyle fissato 2',
      en: 'Pinned Ghostyle 2',
      pt: 'Ghostyle fixado 2',
      notes: 'Glossary: Ghostyle, pinned.',
   },
   record_2s_title: {
      context: 'lab.html:84',
      it: 'Registra 2s',
      en: 'Record 2s',
      pt: 'Gravar 2s',
   },
   record_button: {
      context: 'lab.html:86',
      it: 'Registra',
      en: 'Record',
      pt: 'Gravar',
   },
   language_label: {
      context: 'lab.html:118',
      it: 'Lingua',
      en: 'Language',
      pt: 'Idioma',
   },
   language_help: {
      context: 'lab.html:118',
      it: 'Lingua dell\'interfaccia',
      en: 'Interface language',
      pt: 'Idioma da interface',
   },
   saved_faces_title: {
      context: 'lab.html:92; lab.html:95; lab.html:210',
      it: 'Volti salvati',
      en: 'Saved faces',
      pt: 'Rostos salvos',
   },
   close_button: {
      context: 'lab.html:93; lab.html:102; lab.html:169; lab.html:180; lab.html:191; lab.html:238; lab.html:255',
      it: 'Chiudi',
      en: 'Close',
      pt: 'Fechar',
   },
   on_device_kicker: {
      context: 'lab.html:94; lab.html:103; lab.html:205',
      it: 'Sul dispositivo',
      en: 'On device',
      pt: 'No dispositivo',
   },
   saved_faces_description: {
      context: 'lab.html:96',
      it: 'Baseline salvate su questo dispositivo. Il match viene misurato rispetto a quella attiva.',
      en: 'Baselines stored on this device. The match is measured against the active one.',
      pt: 'Bases salvas neste dispositivo. A correspondência é medida contra a base ativa.',
      notes: 'Glossary: baseline, match.',
   },
   settings_title: {
      context: 'lab.html:101; lab.html:104; lab.html:212',
      it: 'Impostazioni',
      en: 'Settings',
      pt: 'Configurações',
   },
   lab_intro_note: {
      context: 'lab.html:106',
      it: 'Laboratorio Web AR in tempo reale per sviluppare camouflage contro il riconoscimento facciale.',
      en: 'Real-time Web AR lab for developing face-recognition camouflage.',
      pt: 'Laboratório Web AR em tempo real para desenvolver camuflagem contra reconhecimento facial.',
      notes: 'Glossary: Web AR, face recognition, camouflage.',
   },
   ghostyles_heading: {
      context: 'lab.html:109',
      it: 'Ghostyle',
      en: 'Ghostyles',
      pt: 'Ghostyles',
      notes: 'Glossary: Ghostyle.',
   },
   camera_heading: {
      context: 'lab.html:117',
      it: 'Camera',
      en: 'Camera',
      pt: 'Câmera',
   },
   front_back_hint: {
      context: 'lab.html:118',
      it: 'Frontale / posteriore',
      en: 'Front / back',
      pt: 'Frontal / traseira',
   },
   fullscreen_label: {
      context: 'lab.html:120',
      it: 'Schermo intero',
      en: 'Fullscreen',
      pt: 'Tela cheia',
   },
   fullscreen_help: {
      context: 'lab.html:120',
      it: 'Riempi lo schermo',
      en: 'Fill the screen',
      pt: 'Preencher a tela',
   },
   ghostyles_defaults_note: {
      context: 'lab.html:110',
      it: 'I predefiniti arrivano dalle prime due voci in ghostyles.json.',
      en: 'Defaults come from the first two entries in ghostyles.json.',
      pt: 'Os padrões vêm das duas primeiras entradas em ghostyles.json.',
      notes: 'Glossary: ghostyles.json.',
   },
   reload_ghostyles_button: {
      context: 'lab.html:113',
      it: 'Ricarica Ghostyle',
      en: 'Reload Ghostyles',
      pt: 'Recarregar Ghostyles',
      notes: 'Glossary: Ghostyle.',
   },
   flip_camera_label: {
      context: 'lab.html:118; lab.html:119',
      it: 'Cambia fotocamera',
      en: 'Flip camera',
      pt: 'Trocar câmera',
   },
   enter_fullscreen_button: {
      context: 'lab.html:121; lab-js/lab-ui.js:118',
      it: 'Entra in schermo intero',
      en: 'Enter fullscreen',
      pt: 'Entrar em tela cheia',
   },
   exit_fullscreen_button: {
      context: 'lab-js/lab-ui.js:116',
      it: 'Esci dallo schermo intero',
      en: 'Exit fullscreen',
      pt: 'Sair da tela cheia',
   },
   mirror_preview_label: {
      context: 'lab.html:122',
      it: 'Anteprima speculare',
      en: 'Mirror preview',
      pt: 'Prévia espelhada',
   },
   mirror_preview_help: {
      context: 'lab.html:122',
      it: 'Specchia l\'immagine, non la camera',
      en: 'Flip the image, not the camera',
      pt: 'Espelha a imagem, não a câmera',
   },
   variables_heading: {
      context: 'lab.html:127',
      it: 'Variabili',
      en: 'Variables',
      pt: 'Variáveis',
   },
   hardcoded_note: {
      context: 'lab.html:127',
      it: '(normalmente hardcoded)',
      en: '(normally hardcoded)',
      pt: '(normalmente fixas no código)',
      notes: 'Glossary: hardcoded.',
   },
   match_threshold_label: {
      context: 'lab.html:128; lab.html:154',
      it: 'Soglia di riconoscimento',
      en: 'Match threshold',
      pt: 'Limite de correspondência',
      notes: 'Glossary: match threshold.',
   },
   match_threshold_help: {
      context: 'lab.html:128',
      it: 'Distanza sopra cui è "nessuna corrispondenza"',
      en: 'Distance above which it is "no match"',
      pt: 'Distância acima da qual é "sem correspondência"',
      notes: 'Glossary: distance, no match.',
   },
   analysis_frequency_label: {
      context: 'lab.html:130',
      it: 'Frequenza di analisi',
      en: 'Analysis frequency',
      pt: 'Frequência da análise',
   },
   analysis_frequency_help: {
      context: 'lab.html:130',
      it: 'Quanto spesso il match viene rimisurato',
      en: 'How often the match is re-measured',
      pt: 'Com que frequência a correspondência é medida de novo',
      notes: 'Glossary: match.',
   },
   fps_option_heavy: {
      context: 'lab.html:134',
      it: '30 ms · pesante',
      en: '30 ms · heavy',
      pt: '30 ms · pesado',
   },
   fps_option_fast: {
      context: 'lab.html:135',
      it: '60 ms · veloce',
      en: '60 ms · fast',
      pt: '60 ms · rápido',
   },
   fps_option_medium: {
      context: 'lab.html:136',
      it: '90 ms · medio',
      en: '90 ms · medium',
      pt: '90 ms · médio',
   },
   fps_option_battery: {
      context: 'lab.html:137',
      it: '120 ms · leggero sulla batteria',
      en: '120 ms · easy on battery',
      pt: '120 ms · leve para a bateria',
   },
   estimated_opacity_label: {
      context: 'lab.html:137',
      it: 'Opacità stimata',
      en: 'Estimated opacity',
      pt: 'Opacidade estimada',
   },
   estimated_opacity_help: {
      context: 'lab.html:137',
      it: 'Forza predefinita del Ghostyle',
      en: 'Default Ghostyle strength',
      pt: 'Força padrão do Ghostyle',
      notes: 'Glossary: Ghostyle.',
   },
   faces_heading: {
      context: 'lab.html:142; lab.html:211',
      it: 'Volti',
      en: 'Faces',
      pt: 'Rostos',
   },
   delete_all_faces_label: {
      context: 'lab.html:143',
      it: 'Cancella tutti i volti',
      en: 'Delete all faces',
      pt: 'Excluir todos os rostos',
   },
   delete_all_faces_help: {
      context: 'lab.html:143',
      it: 'Cancella ogni baseline salvata su questo dispositivo',
      en: 'Wipes every saved baseline on this device',
      pt: 'Apaga todas as bases salvas neste dispositivo',
      notes: 'Glossary: baseline.',
   },
   delete_all_button: {
      context: 'lab.html:144',
      it: 'Cancella tutto',
      en: 'Delete all',
      pt: 'Excluir tudo',
   },
   analyze_current_frame_label: {
      context: 'lab.html:145',
      it: 'Analizza frame corrente',
      en: 'Analyze current frame',
      pt: 'Analisar quadro atual',
      notes: 'Glossary: frame.',
   },
   analyze_current_frame_help: {
      context: 'lab.html:145',
      it: 'Apri la diagnostica prima/dopo',
      en: 'Open the before/after diagnostic',
      pt: 'Abrir o diagnóstico antes/depois',
   },
   analyze_button: {
      context: 'lab.html:146',
      it: 'Analizza',
      en: 'Analyze',
      pt: 'Analisar',
   },
   archive_mode_heading: {
      context: 'lab.html:152',
      it: 'Archivio e modalità',
      en: 'Archive & mode',
      pt: 'Arquivo e modo',
   },
   saved_faces_metric: {
      context: 'lab.html:154',
      it: 'Volti salvati',
      en: 'Saved faces',
      pt: 'Rostos salvos',
   },
   next_id_metric: {
      context: 'lab.html:155',
      it: 'Prossimo ID',
      en: 'Next ID',
      pt: 'Próximo ID',
   },
   active_effect_metric: {
      context: 'lab.html:157',
      it: 'Effetto attivo',
      en: 'Active effect',
      pt: 'Efeito ativo',
   },
   tracking_metric: {
      context: 'lab.html:158',
      it: 'Tracciamento',
      en: 'Tracking',
      pt: 'Rastreamento',
      notes: 'Glossary: tracking.',
   },
   logs_heading: {
      context: 'lab.html:163',
      it: 'Log',
      en: 'Logs',
      pt: 'Registros',
   },
   waiting_webcam_log: {
      context: 'lab.html:162',
      it: 'In attesa che la webcam si avvii…',
      en: 'Waiting for the webcam to start…',
      pt: 'Aguardando a webcam iniciar…',
   },
   online_kicker: {
      context: 'lab.html:170; lab.html:181; lab.html:192; lab.html:218',
      it: 'Online',
      en: 'Online',
      pt: 'Online',
   },
   upload_report_title: {
      context: 'lab.html:168; lab.html:171; lab.html:220',
      it: 'Carica e segnala',
      en: 'Upload & report',
      pt: 'Enviar e relatar',
   },
   upload_report_description: {
      context: 'lab.html:172',
      it: 'Invia una clip registrata o una prova di un sistema reale. Passa da internet: condividi solo ciò che per te è sicuro.',
      en: 'Send a recorded clip or evidence of a real-world deployment. Goes over the internet — share only what is safe for you.',
      pt: 'Envie um clipe gravado ou prova de uma instalação real. Vai pela internet: compartilhe só o que for seguro para você.',
   },
   share_clip_title: {
      context: 'lab.html:174',
      it: 'Condividi una clip',
      en: 'Share a clip',
      pt: 'Compartilhar um clipe',
   },
   no_clips_recorded: {
      context: 'lab.html:174; lab-js/lab-ui.js:142',
      it: 'Nessuna clip registrata.',
      en: 'No clips recorded yet.',
      pt: 'Nenhum clipe gravado ainda.',
   },
   clips_ready_to_send: {
      context: 'lab-js/lab-ui.js:142',
      it: '{count} clip pronte da inviare.',
      en: '{count} clip(s) ready to send.',
      pt: '{count} clipe(s) prontos para enviar.',
   },
   upload_record_first_help: {
      context: 'lab.html:179',
      it: 'Registra una breve clip con il volto truccato dalla barra laterale, poi rivedila qui prima di consentire l\'upload.',
      en: 'Record a short painted-face clip from the rail, then review it here before consenting to upload.',
      pt: 'Grave um clipe curto com o rosto pintado pela barra lateral e revise aqui antes de consentir o envio.',
   },
   upload_clip_list_label: {
      context: 'lab.html:183',
      it: 'Clip registrate',
      en: 'Recorded clips',
      pt: 'Clipes gravados',
   },
   upload_note_label: {
      context: 'lab.html:186',
      it: 'Nota per i moderatori',
      en: 'Note for moderators',
      pt: 'Nota para moderadores',
   },
   upload_note_placeholder: {
      context: 'lab.html:187',
      it: 'Cosa mostra questa clip?',
      en: 'What is this clip showing?',
      pt: 'O que este clipe mostra?',
   },
   upload_consent_copy: {
      context: 'lab.html:191',
      it: 'Acconsento a inviare questa clip con volto truccato al server Ghostmaxxing per archiviazione, moderazione umana, possibile pubblicazione web/feed/ActivityPub dopo approvazione, e cancellazione tramite ricevuta privata.',
      en: 'I consent to send this painted-face clip to the Ghostmaxxing server for storage, human moderation, possible public web/feed/ActivityPub publication after approval, and deletion by private receipt token.',
      pt: 'Consinto enviar este clipe com rosto pintado ao servidor Ghostmaxxing para armazenamento, moderação humana, possível publicação web/feed/ActivityPub após aprovação e exclusão por recibo privado.',
   },
   upload_submit_button: {
      context: 'lab.html:194',
      it: 'Invia in moderazione',
      en: 'Submit to moderation',
      pt: 'Enviar para moderação',
   },
   upload_discard_button: {
      context: 'lab.html:195',
      it: 'Scarta clip',
      en: 'Discard clip',
      pt: 'Descartar clipe',
   },
   upload_meta_recorded_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Registrata',
      en: 'Recorded',
      pt: 'Gravado',
   },
   upload_meta_size_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Dimensione',
      en: 'Size',
      pt: 'Tamanho',
   },
   upload_meta_ghostyle_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Ghostyle',
      en: 'Ghostyle',
      pt: 'Ghostyle',
   },
   upload_meta_result_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Risultato',
      en: 'Result',
      pt: 'Resultado',
   },
   upload_clip_ready_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Clip pronta nel browser. Nessun upload finche non dai consenso.',
      en: 'Clip ready in the browser. Nothing uploads until you consent.',
      pt: 'Clipe pronto no navegador. Nada é enviado até você consentir.',
   },
   upload_clip_discarded_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Clip scartata.',
      en: 'Clip discarded.',
      pt: 'Clipe descartado.',
   },
   upload_receipt_created_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Upload ricevuto. La ricevuta privata è nel log.',
      en: 'Upload received. The private receipt is in the log.',
      pt: 'Envio recebido. O recibo privado está no registro.',
   },
   receipt_log_title: {
      context: 'lab.html:201',
      it: 'Log ricevute',
      en: 'Receipt log',
      pt: 'Registro de recibos',
   },
   receipt_log_description: {
      context: 'lab.html:202',
      it: 'Ricevute private da questo browser. Conservale per raggiungere il futuro URL pubblico e revocare l\'upload con il delete token.',
      en: 'Private receipts from this browser. Keep them to reach the future public URL and revoke the upload with the delete token.',
      pt: 'Recibos privados deste navegador. Guarde-os para acessar o futuro URL público e revogar o envio com o token de exclusão.',
   },
   receipt_log_empty: {
      context: 'lab-js/upload-consent.js',
      it: 'Nessuna ricevuta salvata in questo browser.',
      en: 'No receipts saved in this browser.',
      pt: 'Nenhum recibo salvo neste navegador.',
   },
   receipt_status_pending: {
      context: 'lab-js/upload-consent.js',
      it: 'in moderazione',
      en: 'pending',
      pt: 'pendente',
   },
   receipt_status_deleted: {
      context: 'lab-js/upload-consent.js',
      it: 'revocata',
      en: 'revoked',
      pt: 'revogado',
   },
   receipt_status_delete_failed: {
      context: 'lab-js/upload-consent.js',
      it: 'revoca fallita',
      en: 'revoke failed',
      pt: 'revogação falhou',
   },
   receipt_status_imported: {
      context: 'lab-js/upload-consent.js',
      it: 'importata',
      en: 'imported',
      pt: 'importado',
   },
   receipt_upload_id_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Upload ID',
      en: 'Upload ID',
      pt: 'ID do envio',
   },
   receipt_consent_label: {
      context: 'lab-js/upload-consent.js',
      it: 'Consenso',
      en: 'Consent',
      pt: 'Consentimento',
   },
   receipt_open_public_button: {
      context: 'lab-js/upload-consent.js',
      it: 'Apri URL pubblico',
      en: 'Open public URL',
      pt: 'Abrir URL público',
   },
   receipt_copy_private_button: {
      context: 'lab-js/upload-consent.js',
      it: 'Copia ricevuta privata',
      en: 'Copy private receipt',
      pt: 'Copiar recibo privado',
   },
   receipt_revoke_button: {
      context: 'lab-js/upload-consent.js',
      it: 'Revoca',
      en: 'Revoke',
      pt: 'Revogar',
   },
   receipt_copied_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Ricevuta privata copiata.',
      en: 'Private receipt copied.',
      pt: 'Recibo privado copiado.',
   },
   receipt_copy_failed_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Impossibile copiare la ricevuta privata.',
      en: 'Could not copy the private receipt.',
      pt: 'Não foi possível copiar o recibo privado.',
   },
   receipt_revoke_working_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Revoca in corso...',
      en: 'Revoking...',
      pt: 'Revogando...',
   },
   receipt_revoke_done_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Upload revocato.',
      en: 'Upload revoked.',
      pt: 'Envio revogado.',
   },
   receipt_revoke_failed_status: {
      context: 'lab-js/upload-consent.js',
      it: 'Revoca non riuscita: {message}',
      en: 'Revoke failed: {message}',
      pt: 'Revogação falhou: {message}',
   },
   report_deployment_title: {
      context: 'lab.html:175',
      it: 'Divulgazione riservata',
      en: 'Confidential Disclosure',
      pt: 'Divulgação confidencial',
      notes: 'Glossary: deployment.',
   },
   report_deployment_description: {
      context: 'lab.html:175',
      it: 'Dove il riconoscimento facciale appare nello spazio pubblico, chi lo gestisce, che aspetto ha.',
      en: 'Where face recognition appears in public space, who runs it, what it looks like.',
      pt: 'Onde o reconhecimento facial aparece no espaço público, quem opera e como ele se parece.',
      notes: 'Glossary: face recognition.',
   },
   safety_check_up_first: {
      context: 'lab.html:175',
      it: 'Controllo di sicurezza prima',
      en: 'Safety check-up first',
      pt: 'Verificação de segurança primeiro',
   },
   shared_gallery_title: {
      context: 'lab.html:179; lab.html:182; lab.html:223',
      it: 'Galleria condivisa',
      en: 'Shared gallery',
      pt: 'Galeria compartilhada',
   },
   shared_gallery_description: {
      context: 'lab.html:183',
      it: 'Risultati e clip pubblicati dalla community. Caricati dal server.',
      en: 'Results and clips the community has published. Loaded from the server.',
      pt: 'Resultados e clipes publicados pela comunidade. Carregados do servidor.',
   },
   gallery_loading_status: {
      context: 'lab.html; lab-js/gallery.js',
      it: 'Caricamento galleria…',
      en: 'Loading gallery…',
      pt: 'Carregando galeria…',
   },
   gallery_empty_status: {
      context: 'lab-js/gallery.js',
      it: 'Non ci sono ancora immagini pubblicate.',
      en: 'No published pictures yet.',
      pt: 'Ainda não há imagens publicadas.',
   },
   gallery_load_failed_status: {
      context: 'lab-js/gallery.js',
      it: 'Impossibile caricare la galleria da questo server.',
      en: 'Could not load the gallery from this server.',
      pt: 'Não foi possível carregar a galeria deste servidor.',
   },
   gallery_production_fallback: {
      context: 'lab.html; lab-js/gallery.js',
      it: 'Clicca per caricare da ghostmaxxing.vecna.eu',
      en: 'Click to pull from ghostmaxxing.vecna.eu',
      pt: 'Clique para carregar de ghostmaxxing.vecna.eu',
   },
   gallery_image_alt: {
      context: 'lab-js/gallery.js',
      it: 'Immagine della comunità Ghostmaxxing',
      en: 'Ghostmaxxing community image',
      pt: 'Imagem da comunidade Ghostmaxxing',
   },
   gallery_demo_broke: {
      context: 'lab.html:187',
      it: '0.71 ✓ rotto',
      en: '0.71 ✓ broke',
      pt: '0.71 ✓ quebrou',
   },
   gallery_demo_clip: {
      context: 'lab.html:188',
      it: 'clip 2s',
      en: '2s clip',
      pt: 'clipe 2s',
   },
   info_title: {
      context: 'lab.html:190; lab.html:225',
      it: 'Info',
      en: 'Info',
      pt: 'Info',
   },
   info_description: {
      context: 'lab.html:197',
      it: 'Un laboratorio in tempo reale per testare il camouflage contro il riconoscimento facciale. Cambia l\'aspetto del tuo volto, osserva come reagisce una pipeline locale di riconoscimento, e conserva ciò che funziona.',
      en: 'A real-time lab for testing face-recognition camouflage. Change how your face looks, watch a local recognition pipeline react, and keep what works.',
      pt: 'Um laboratório em tempo real para testar camuflagem contra reconhecimento facial. Mude a aparência do seu rosto, veja uma pipeline local de reconhecimento reagir e guarde o que funciona.',
      notes: 'Glossary: face recognition, pipeline.',
   },
   info_not_invisible: {
      context: 'lab.html:198',
      it: 'Non si tratta di diventare invisibili: si tratta di rendere il sistema abbastanza visibile da poterlo testare.',
      en: 'Not about becoming invisible — about making the system visible enough to test.',
      pt: 'Não é sobre ficar invisível: é sobre tornar o sistema visível o suficiente para testar.',
   },
   initiative_note: {
      context: 'lab.html:199',
      it: 'Software indipendente usato da Ghòstati!, l\'iniziativa del Sindacato Universale di NINA che organizza workshop e gestisce le segnalazioni.',
      en: 'Independent software used by Ghòstati!, the initiative of NINA’s Universal Union that organises workshops and handles Confidential Disclosure.',
      pt: 'Software independente usado por Ghòstati!, a iniciativa da União Universal da NINA que organiza workshops e recebe denúncias.',
   },
   main_nav_label: {
      context: 'lab.html:203',
      it: 'Principale',
      en: 'Main',
      pt: 'Principal',
   },
   save_button: {
      context: 'lab.html:207',
      it: 'Salva',
      en: 'Save',
      pt: 'Salvar',
   },
   upload_button: {
      context: 'lab.html:221',
      it: 'Carica',
      en: 'Upload',
      pt: 'Enviar',
   },
   gallery_button: {
      context: 'lab.html:224',
      it: 'Galleria',
      en: 'Gallery',
      pt: 'Galeria',
   },
   makeup_analysis_label: {
      context: 'lab.html:250',
      it: 'Analisi del trucco',
      en: 'Makeup analysis',
      pt: 'Análise da maquiagem',
   },
   copy_report_button: {
      context: 'lab.html:254',
      it: 'Copia report',
      en: 'Copy report',
      pt: 'Copiar relatório',
   },
   not_available_label: {
      context: 'lab-js/dom.js:123',
      it: 'N/D',
      en: 'N/A',
      pt: 'N/D',
   },
   off_status: {
      context: 'lab-js/dom.js:124',
      it: 'off',
      en: 'off',
      pt: 'off',
   },
   none_status: {
      context: 'lab.html:157',
      it: 'nessuno',
      en: 'none',
      pt: 'nenhum',
   },
   active_style_missing_console: {
      context: 'lab-js/dom.js:172',
      it: 'Nessuno stile trovato per l\'effetto attivo {effect}',
      en: 'No style found for active effect {effect}',
      pt: 'Nenhum estilo encontrado para o efeito ativo {effect}',
   },
   mirror_webcam_on_status: {
      context: 'lab-js/main.js:42; lab-js/camera.js:71',
      it: 'Webcam speculare: ON',
      en: 'Mirror webcam: ON',
      pt: 'Webcam espelhada: ON',
   },
   mirror_webcam_button: {
      context: 'lab-js/main.js:42; lab-js/camera.js:71',
      it: 'Webcam speculare',
      en: 'Mirror webcam',
      pt: 'Espelhar webcam',
   },
   switching_camera_log: {
      context: 'lab-js/main.js:50',
      it: 'Cambio fotocamera... ({mode})',
      en: 'Switching camera... ({mode})',
      pt: 'Trocando câmera... ({mode})',
   },
   camera_switch_error: {
      context: 'lab-js/main.js:57',
      it: 'Errore nel cambio fotocamera.',
      en: 'Error while switching camera.',
      pt: 'Erro ao trocar a câmera.',
   },
   loading_models_status: {
      context: 'lab-js/main.js:142',
      it: 'caricamento modelli',
      en: 'loading models',
      pt: 'carregando modelos',
   },
   error_status: {
      context: 'lab-js/main.js:164',
      it: 'errore',
      en: 'error',
      pt: 'erro',
   },
   loading_error_log: {
      context: 'lab-js/main.js:560',
      it: 'Errore durante il caricamento: {message}',
      en: 'Error while loading: {message}',
      pt: 'Erro ao carregar: {message}',
   },
   save_face_error: {
      context: 'lab-js/main.js:522',
      it: 'Errore durante il salvataggio del volto.',
      en: 'Error while saving the face.',
      pt: 'Erro ao salvar o rosto.',
   },
   makeup_analysis_error: {
      context: 'lab-js/main.js:534',
      it: 'Errore durante l\'analisi del trucco.',
      en: 'Error while analyzing the makeup.',
      pt: 'Erro ao analisar a maquiagem.',
   },
   error_console_prefix: {
      context: 'lab-js/main.js:162',
      it: 'Errore:',
      en: 'Error:',
      pt: 'Erro:',
   },
   face_thumbnail_alt: {
      context: 'lab-js/main.js:296',
      it: 'Miniatura volto ID {id}',
      en: 'Face thumbnail ID {id}',
      pt: 'Miniatura do rosto ID {id}',
   },
   no_preview: {
      context: 'lab-js/main.js:302; lab-js/analyze-panel.js:138',
      it: 'nessuna anteprima',
      en: 'no preview',
      pt: 'sem prévia',
   },
   delete_id_label: {
      context: 'lab-js/main.js:334; lab-js/main.js:346; lab-js/main.js:350',
      it: 'Cancella ID {id}',
      en: 'Delete ID {id}',
      pt: 'Excluir ID {id}',
   },
   confirm_delete_id_label: {
      context: 'lab-js/main.js:355; lab-js/main.js:356',
      it: 'Conferma cancellazione ID {id}',
      en: 'Confirm deletion of ID {id}',
      pt: 'Confirmar exclusão do ID {id}',
   },
   no_saved_faces_empty: {
      context: 'lab-js/main.js:381',
      it: 'Nessun volto salvato.',
      en: 'No saved faces.',
      pt: 'Nenhum rosto salvo.',
   },
   confirm_question: {
      context: 'lab-js/main.js:542; lab-js/main.js:546; lab-js/main.js:548',
      it: 'Conferma?',
      en: 'Confirm?',
      pt: 'Confirmar?',
   },
   loading_face_system_log: {
      context: 'lab-js/main.js:556',
      it: 'Caricamento sistema di riconoscimento facciale (face-api.js)...',
      en: 'Loading face-recognition system (face-api.js)...',
      pt: 'Carregando sistema de reconhecimento facial (face-api.js)...',
      notes: 'Glossary: face-api.js, face recognition.',
   },
   loading_embedder_log: {
      context: 'lab-js/main.js:564',
      it: 'Caricamento ImageEmbedder per il motore di riconoscimento 3D...',
      en: 'Loading ImageEmbedder for the 3D recognition engine...',
      pt: 'Carregando ImageEmbedder para o motor de reconhecimento 3D...',
      notes: 'Glossary: ImageEmbedder, 3D recognition engine.',
   },
   plugin_reload_started_log: {
      context: 'lab-js/main.js:429',
      it: 'Ricarica plugin in corso...',
      en: 'Reloading plugins...',
      pt: 'Recarregando plugins...',
   },
   plugin_reload_done_log: {
      context: 'lab-js/main.js:434',
      it: 'Reload completato: {count} plugin caricati.',
      en: 'Reload complete: {count} plugins loaded.',
      pt: 'Recarga concluída: {count} plugins carregados.',
   },
   plugin_reload_error_log: {
      context: 'lab-js/main.js:436',
      it: 'Errore durante reload plugins: {message}',
      en: 'Error while reloading plugins: {message}',
      pt: 'Erro ao recarregar plugins: {message}',
   },
   thumbnail_capture_failed_log: {
      context: 'lab-js/main.js:485',
      it: 'Acquisizione miniatura fallita: {message}',
      en: 'Thumbnail capture failed: {message}',
      pt: 'Falha ao capturar miniatura: {message}',
   },
   embedder_unavailable_log: {
      context: 'lab-js/main.js:568',
      it: 'ImageEmbedder non disponibile: {message} — solo face-api attivo.',
      en: 'ImageEmbedder unavailable: {message} — only face-api is active.',
      pt: 'ImageEmbedder indisponível: {message} — só o face-api está ativo.',
      notes: 'Glossary: ImageEmbedder, face-api.',
   },
   loading_makeup_plugins_log: {
      context: 'lab-js/main.js:571',
      it: 'Caricamento plugin di makeup in corso...',
      en: 'Loading makeup plugins...',
      pt: 'Carregando plugins de maquiagem...',
   },
   ghostyles_json_error_log: {
      context: 'lab-js/main.js:593',
      it: 'Errore durante la lettura di ghostyles.json: {message}',
      en: 'Error while reading ghostyles.json: {message}',
      pt: 'Erro ao ler ghostyles.json: {message}',
   },
   init_complete_webcam_log: {
      context: 'lab-js/main.js:596',
      it: 'Inizializzazione completata. Avvio webcam in corso...',
      en: 'Initialization complete. Starting webcam...',
      pt: 'Inicialização concluída. Iniciando webcam...',
   },
   webcam_permission_error: {
      context: 'lab-js/main.js:600',
      it: 'Impossibile inizializzare webcam: verifica i permessi camera per {origin}',
      en: 'Could not start webcam: check camera permissions for {origin}',
      pt: 'Não foi possível iniciar a webcam: verifique as permissões da câmera para {origin}',
   },
   ready_start_log: {
      context: 'lab-js/main.js:621',
      it: 'Tutto pronto! Inizia scansionando il tuo volto o attivando una guida makeup.',
      en: 'All set! Start by scanning your face or turning on a makeup guide.',
      pt: 'Tudo pronto! Comece escaneando seu rosto ou ativando uma guia de maquiagem.',
   },
   face_api_models_not_loaded_log: {
      context: 'lab-js/engine.js:27',
      it: '[ERROR] face-api modelli non caricati. Riprova tra pochi secondi.',
      en: '[ERROR] face-api models not loaded. Try again in a few seconds.',
      pt: '[ERROR] modelos face-api não carregados. Tente de novo em alguns segundos.',
      notes: 'Glossary: face-api.',
   },
   no_face_webcam_log: {
      context: 'lab-js/engine.js:38',
      it: 'Nessun volto rilevato nella webcam.',
      en: 'No face detected in the webcam.',
      pt: 'Nenhum rosto detectado na webcam.',
   },
   face_api_error_log: {
      context: 'lab-js/engine.js:47',
      it: '[ERRORE face-api] {message}',
      en: '[face-api ERROR] {message}',
      pt: '[ERRO face-api] {message}',
      notes: 'Glossary: face-api.',
   },
   face_saved_log: {
      context: 'lab-js/engine.js:330',
      it: 'Impronta biometrica salvata con ID {id}. Detection score: {score}.',
      en: 'Biometric faceprint saved with ID {id}. Detection score: {score}.',
      pt: 'Impressão biométrica salva com ID {id}. Pontuação da detecção: {score}.',
      notes: 'Glossary: biometric faceprint, detection score.',
   },
   match_2d_ghostyle_unclear_headline: {
      context: 'lab-js/landmark-analysis.js:134',
      it: 'Il rilevatore con il Ghostyle vede il volto con ID {id} - diversita {diversity}%.',
      en: 'With the Ghostyle, the detector sees the face as ID {id} - diversity {diversity}%.',
      pt: 'Com o Ghostyle, o detector vê o rosto como ID {id} - diversidade {diversity}%.',
      notes: 'Glossary: Ghostyle, detector, diversity.',
   },
   match_2d_detector_failed_headline: {
      context: 'lab-js/landmark-analysis.js:142',
      it: 'Rilevatore ingannato dal Ghostyle! face-api non trova un volto nel disegno composito.',
      en: 'Detector fooled by the Ghostyle! face-api does not find a face in the composite drawing.',
      pt: 'Detector enganado pelo Ghostyle! face-api não encontra um rosto no desenho composto.',
      notes: 'Glossary: detector, Ghostyle, face-api, composite.',
   },
   match_2d_weak_detection_headline: {
      context: 'lab-js/landmark-analysis.js:150',
      it: 'Individuazione sul Ghostyle con bassa confidenza (face-api non vede chiaramente un volto).',
      en: 'Low-confidence detection on the Ghostyle (face-api does not clearly see a face).',
      pt: 'Detecção com baixa confiança no Ghostyle (face-api não vê claramente um rosto).',
      notes: 'Glossary: detection confidence, Ghostyle, face-api.',
   },
   match_2d_ghostyle_eluded_headline: {
      context: 'lab-js/landmark-analysis.js:159',
      it: 'Ghostyle attivo: volto rilevato ma diversita {diversity}% sopra soglia {threshold}%.',
      en: 'Ghostyle active: face detected, but diversity {diversity}% is above threshold {threshold}%.',
      pt: 'Ghostyle ativo: rosto detectado, mas diversidade {diversity}% acima do limite {threshold}%.',
      notes: 'Glossary: Ghostyle, diversity, threshold.',
   },
   match_2d_live_matched_headline: {
      context: 'lab-js/landmark-analysis.js:169',
      it: 'Corrispondenza trovata: ID {id} (diversita {diversity}% sotto soglia {threshold}%).',
      en: 'Match found: ID {id} (diversity {diversity}% below threshold {threshold}%).',
      pt: 'Correspondência encontrada: ID {id} (diversidade {diversity}% abaixo do limite {threshold}%).',
      notes: 'Glossary: match, diversity, threshold.',
   },
   match_2d_live_eluded_headline: {
      context: 'lab-js/landmark-analysis.js:178',
      it: 'Nessuna corrispondenza: diversita {diversity}% sopra soglia {threshold}%.',
      en: 'No match: diversity {diversity}% above threshold {threshold}%.',
      pt: 'Sem correspondência: diversidade {diversity}% acima do limite {threshold}%.',
      notes: 'Glossary: match, diversity, threshold.',
   },
   webcam_unavailable_log: {
      context: 'lab-js/camera.js:51',
      it: 'Webcam non disponibile in questo contesto.{hint}',
      en: 'Webcam unavailable in this context.{hint}',
      pt: 'Webcam indisponível neste contexto.{hint}',
   },
   webcam_https_hint: {
      context: 'lab-js/camera.js:50',
      it: ' La pagina deve essere servita via HTTPS o da localhost (su mobile l\'IP locale non basta).',
      en: ' The page must be served over HTTPS or from localhost (on mobile, a local IP is not enough).',
      pt: ' A página deve ser servida por HTTPS ou por localhost (no celular, um IP local não basta).',
   },
   webcam_live_status: {
      context: 'lab-js/camera.js:79',
      it: 'webcam attiva',
      en: 'webcam active',
      pt: 'webcam ativa',
   },
   webcam_active_log: {
      context: 'lab-js/camera.js:80',
      it: 'Webcam attiva. Premi l\'icona bersaglio per la scansione o scegli un effetto.',
      en: 'Webcam active. Press the target icon to scan or choose an effect.',
      pt: 'Webcam ativa. Pressione o ícone de alvo para escanear ou escolha um efeito.',
   },
   webcam_stream_inactive_log: {
      context: 'lab-js/camera.js:188',
      it: 'Errore: Webcam stream non attivo.',
      en: 'Error: webcam stream is not active.',
      pt: 'Erro: o stream da webcam não está ativo.',
   },
   recording_started_log: {
      context: 'lab-js/camera.js:198',
      it: 'Registrazione avviata...',
      en: 'Recording started...',
      pt: 'Gravação iniciada...',
   },
   recording_queued_log: {
      context: 'lab-js/camera.js:248',
      it: 'Registrazione pronta nel browser: {filename}',
      en: 'Recording ready in the browser: {filename}',
      pt: 'Gravação pronta no navegador: {filename}',
   },
   video_uploading_log: {
      context: 'lab-js/camera.js:233',
      it: 'Caricamento del video sul server in corso...',
      en: 'Uploading video to the server...',
      pt: 'Enviando vídeo para o servidor...',
   },
   video_upload_done_log: {
      context: 'lab-js/camera.js:245',
      it: 'Caricamento completato con successo sul server (HTTP {status}) - File: {filename}',
      en: 'Upload completed successfully on the server (HTTP {status}) - File: {filename}',
      pt: 'Envio concluído com sucesso no servidor (HTTP {status}) - Arquivo: {filename}',
   },
   video_upload_http_error_log: {
      context: 'lab-js/camera.js:247',
      it: 'Errore durante il caricamento del video: Server HTTP {status} {statusText}',
      en: 'Error while uploading video: server HTTP {status} {statusText}',
      pt: 'Erro ao enviar vídeo: servidor HTTP {status} {statusText}',
   },
   video_upload_network_error_log: {
      context: 'lab-js/camera.js:250',
      it: 'Errore di rete durante il caricamento del video: {message}',
      en: 'Network error while uploading video: {message}',
      pt: 'Erro de rede ao enviar vídeo: {message}',
   },
   recording_downloaded_log: {
      context: 'lab-js/camera.js:265',
      it: 'Registrazione completata e scaricata: {filename}',
      en: 'Recording completed and downloaded: {filename}',
      pt: 'Gravação concluída e baixada: {filename}',
   },
   media_recorder_error_log: {
      context: 'lab-js/camera.js:288',
      it: 'Errore durante l\'inizializzazione di MediaRecorder: {message}',
      en: 'Error while initializing MediaRecorder: {message}',
      pt: 'Erro ao inicializar MediaRecorder: {message}',
   },
   local_archive_cleared_log: {
      context: 'lab-js/db.js:193',
      it: 'Archivio locale cancellato. Il contatore ID riparte da 0.',
      en: 'Local archive cleared. The ID counter restarts from 0.',
      pt: 'Arquivo local apagado. O contador de ID recomeça em 0.',
   },
   incompatible_3d_db_log: {
      context: 'lab-js/db.js:71',
      it: 'Database 3D incompatibile col nuovo modello, svuoto',
      en: '3D database incompatible with the new model, clearing it',
      pt: 'Banco de dados 3D incompatível com o novo modelo, apagando',
      notes: 'Glossary: 3D database.',
   },
   image_embedder_ready_log: {
      context: 'lab-js/engine-3d.js:63',
      it: '[3D] ImageEmbedder pronto.',
      en: '[3D] ImageEmbedder ready.',
      pt: '[3D] ImageEmbedder pronto.',
      notes: 'Glossary: ImageEmbedder.',
   },
   image_embedder_not_loaded_error: {
      context: 'lab-js/engine-3d.js:105',
      it: '[engine-3d] ImageEmbedder non caricato.',
      en: '[engine-3d] ImageEmbedder not loaded.',
      pt: '[engine-3d] ImageEmbedder não carregado.',
      notes: 'Glossary: ImageEmbedder.',
   },
   no_embedding_returned_error: {
      context: 'lab-js/engine-3d.js:110',
      it: 'Nessun embedding restituito dal modello.',
      en: 'No embedding returned by the model.',
      pt: 'Nenhum embedding retornado pelo modelo.',
      notes: 'Glossary: embedding.',
   },
   embedding_extraction_error: {
      context: 'lab-js/engine-3d.js:115',
      it: 'Errore estrazione embedding: {message}',
      en: 'Embedding extraction error: {message}',
      pt: 'Erro ao extrair embedding: {message}',
      notes: 'Glossary: embedding.',
   },
   image_embedder_not_ready_save_log: {
      context: 'lab-js/engine-3d.js:152',
      it: '[3D] ImageEmbedder non pronto — embedding 3D non salvato.',
      en: '[3D] ImageEmbedder not ready — 3D embedding not saved.',
      pt: '[3D] ImageEmbedder não está pronto — embedding 3D não salvo.',
      notes: 'Glossary: ImageEmbedder, embedding.',
   },
   db_3d_not_initialized_log: {
      context: 'lab-js/engine-3d.js:156',
      it: '[3D] DB 3D non inizializzato.',
      en: '[3D] 3D DB not initialized.',
      pt: '[3D] DB 3D não inicializado.',
      notes: 'Glossary: 3D DB.',
   },
   embedding_extraction_log: {
      context: 'lab-js/engine-3d.js:163',
      it: '[3D] Errore estrazione embedding: {message}',
      en: '[3D] Embedding extraction error: {message}',
      pt: '[3D] Erro ao extrair embedding: {message}',
      notes: 'Glossary: embedding.',
   },
   image_embedder_saved_log: {
      context: 'lab-js/engine-3d.js:172',
      it: '[3D] Embedding ImageEmbedder salvato con ID {id}.',
      en: '[3D] ImageEmbedder embedding saved with ID {id}.',
      pt: '[3D] Embedding do ImageEmbedder salvo com ID {id}.',
      notes: 'Glossary: ImageEmbedder, embedding.',
   },
   image_embedder_not_ready_compare_log: {
      context: 'lab-js/engine-3d.js:267',
      it: '[3D] ImageEmbedder non pronto — confronto 3D saltato.',
      en: '[3D] ImageEmbedder not ready — 3D comparison skipped.',
      pt: '[3D] ImageEmbedder não está pronto — comparação 3D ignorada.',
      notes: 'Glossary: ImageEmbedder.',
   },
   live_embedding_extraction_log: {
      context: 'lab-js/engine-3d.js:278',
      it: '[3D] Errore estrazione embedding live: {message}',
      en: '[3D] Live embedding extraction error: {message}',
      pt: '[3D] Erro ao extrair embedding ao vivo: {message}',
      notes: 'Glossary: live embedding.',
   },
   match_3d_ghostyle_matched_headline: {
      context: 'lab-js/engine-3d.js:316',
      it: '[3D] Ghostyle presente: ImageEmbedder abbina ID {id} (similarità {similarity} ≥ {threshold}).',
      en: '[3D] Ghostyle present: ImageEmbedder matches ID {id} (similarity {similarity} ≥ {threshold}).',
      pt: '[3D] Ghostyle presente: ImageEmbedder corresponde ao ID {id} (similaridade {similarity} ≥ {threshold}).',
      notes: 'Glossary: Ghostyle, ImageEmbedder, similarity.',
   },
   match_3d_ghostyle_eluded_headline: {
      context: 'lab-js/engine-3d.js:321',
      it: '[3D] Ghostyle presente: ImageEmbedder non abbina (similarità {similarity} < {threshold}). Embedding visivo spostato.',
      en: '[3D] Ghostyle present: ImageEmbedder does not match (similarity {similarity} < {threshold}). Visual embedding shifted.',
      pt: '[3D] Ghostyle presente: ImageEmbedder não corresponde (similaridade {similarity} < {threshold}). Embedding visual deslocado.',
      notes: 'Glossary: Ghostyle, ImageEmbedder, embedding, similarity.',
   },
   match_3d_empty_db_headline: {
      context: 'lab-js/engine-3d.js:327',
      it: '[3D] DB 3D vuoto, nessun confronto ImageEmbedder.',
      en: '[3D] 3D DB empty, no ImageEmbedder comparison.',
      pt: '[3D] DB 3D vazio, sem comparação do ImageEmbedder.',
      notes: 'Glossary: 3D DB, ImageEmbedder.',
   },
   match_3d_live_matched_headline: {
      context: 'lab-js/engine-3d.js:332',
      it: '[3D] Corrispondenza ImageEmbedder: ID {id} (similarità {similarity} ≥ {threshold}).',
      en: '[3D] ImageEmbedder match: ID {id} (similarity {similarity} ≥ {threshold}).',
      pt: '[3D] Correspondência ImageEmbedder: ID {id} (similaridade {similarity} ≥ {threshold}).',
      notes: 'Glossary: ImageEmbedder, match, similarity.',
   },
   match_3d_live_eluded_headline: {
      context: 'lab-js/engine-3d.js:337',
      it: '[3D] Nessuna corrispondenza ImageEmbedder (max similarità {similarity} < {threshold}).',
      en: '[3D] No ImageEmbedder match (max similarity {similarity} < {threshold}).',
      pt: '[3D] Nenhuma correspondência ImageEmbedder (similaridade máxima {similarity} < {threshold}).',
      notes: 'Glossary: ImageEmbedder, match, similarity.',
   },
   record_clip_first_toast: {
      context: 'lab-js/lab-ui.js:102',
      it: 'Registra prima una clip',
      en: 'Record a clip first',
      pt: 'Grave um clipe primeiro',
   },
   fullscreen_not_available_toast: {
      context: 'lab-js/lab-ui.js:117',
      it: 'Schermo intero non disponibile qui',
      en: 'Fullscreen not available here',
      pt: 'Tela cheia indisponível aqui',
   },
   ghostyle_not_loaded_toast: {
      context: 'lab-js/lab-ui.js:204',
      it: 'Ghostyle "{id}" non caricato',
      en: 'Ghostyle "{id}" not loaded',
      pt: 'Ghostyle "{id}" não carregado',
      notes: 'Glossary: Ghostyle.',
   },
   pinned_to_slot_toast: {
      context: 'lab-js/lab-ui.js:242',
      it: 'Fissato nello slot {slot} → {name}',
      en: 'Pinned to Slot {slot} → {name}',
      pt: 'Fixado no slot {slot} → {name}',
      notes: 'Glossary: pinned, slot.',
   },
   measuring_status: {
      context: 'lab-js/lab-ui.js:302',
      it: 'Misurazione…',
      en: 'Measuring…',
      pt: 'Medindo…',
   },
   no_face_found_status: {
      context: 'lab-js/lab-ui.js:343',
      it: 'Volto non trovato',
      en: 'No face found',
      pt: 'Rosto não encontrado',
   },
   no_face_in_frame_status: {
      context: 'lab-js/lab-ui.js:356',
      it: 'Nessun volto nel frame',
      en: 'No face in frame',
      pt: 'Nenhum rosto no quadro',
      notes: 'Glossary: frame.',
   },
   escaped_status: {
      context: 'lab-js/lab-ui.js:344; lab-js/lab-ui.js:364',
      it: 'Escapou',
      en: 'Escaped',
      pt: 'Escapou',
   },
   recognised_status: {
      context: 'lab-js/lab-ui.js:345; lab-js/lab-ui.js:364',
      it: 'Reconhecido',
      en: 'Recognised',
      pt: 'Reconhecido',
   },
   visual_comparison_title: {
      context: 'lab-js/analyze-panel.js:142',
      it: 'Confronto visivo',
      en: 'Visual comparison',
      pt: 'Comparação visual',
   },
   visual_comparison_label: {
      context: 'lab-js/analyze-panel.js:143',
      it: 'Confronto visivo base vs attuale',
      en: 'Baseline vs current visual comparison',
      pt: 'Comparação visual da base com o rosto atual',
      notes: 'Glossary: baseline.',
   },
   baseline_thumbnail_alt: {
      context: 'lab-js/analyze-panel.js:137',
      it: 'Thumbnail volto base ID {id}',
      en: 'Baseline face thumbnail ID {id}',
      pt: 'Miniatura do rosto base ID {id}',
      notes: 'Glossary: baseline thumbnail.',
   },
   current_thumbnail_alt: {
      context: 'lab-js/analyze-panel.js:150',
      it: 'Thumbnail volto attuale',
      en: 'Current face thumbnail',
      pt: 'Miniatura do rosto atual',
   },
   current_you_label: {
      context: 'lab-js/analyze-panel.js:151',
      it: 'Tu ora',
      en: 'You now',
      pt: 'Você agora',
   },
   face_detected_title: {
      context: 'lab-js/analyze-panel.js:167; lab-js/analyze-panel.js:194',
      it: 'Volto rilevato',
      en: 'Face detected',
      pt: 'Rosto detectado',
   },
   no_face_snapshot: {
      context: 'lab-js/analyze-panel.js:168; lab-js/analyze-panel.js:430',
      it: 'Nessun volto rilevato nello snapshot.',
      en: 'No face detected in the snapshot.',
      pt: 'Nenhum rosto detectado no snapshot.',
      notes: 'Glossary: snapshot.',
   },
   recognition_title: {
      context: 'lab-js/analyze-panel.js:171; lab-js/analyze-panel.js:206',
      it: 'Riconoscimento',
      en: 'Recognition',
      pt: 'Reconhecimento',
   },
   no_recognition_data: {
      context: 'lab-js/analyze-panel.js:172',
      it: 'Nessun dato di riconoscimento disponibile.',
      en: 'No recognition data available.',
      pt: 'Nenhum dado de reconhecimento disponível.',
   },
   no_id_found: {
      context: 'lab-js/analyze-panel.js:180',
      it: 'Nessun ID trovato',
      en: 'No ID found',
      pt: 'Nenhum ID encontrado',
   },
   estimated_age_label: {
      context: 'lab-js/analyze-panel.js:195',
      it: 'Eta stimata:',
      en: 'Estimated age:',
      pt: 'Idade estimada:',
   },
   predicted_gender_label: {
      context: 'lab-js/analyze-panel.js:197',
      it: 'Genere predetto:',
      en: 'Predicted gender:',
      pt: 'Gênero previsto:',
   },
   dominant_emotion_label: {
      context: 'lab-js/analyze-panel.js:199',
      it: 'Emozione dominante:',
      en: 'Dominant emotion:',
      pt: 'Emoção dominante:',
   },
   detection_confidence_label: {
      context: 'lab-js/analyze-panel.js:201; lab-js/analyze-panel.js:422',
      it: 'Confidence detection:',
      en: 'Detection confidence:',
      pt: 'Confiança da detecção:',
      notes: 'Glossary: detection confidence.',
   },
   state_label: {
      context: 'lab-js/analyze-panel.js:207',
      it: 'Stato:',
      en: 'Status:',
      pt: 'Estado:',
   },
   match_with_id_label: {
      context: 'lab-js/analyze-panel.js:208; lab-js/analyze-panel.js:434',
      it: 'Match con ID:',
      en: 'Match with ID:',
      pt: 'Correspondência com ID:',
      notes: 'Glossary: match.',
   },
   diversity_from_baseline_label: {
      context: 'lab-js/analyze-panel.js:209; lab-js/analyze-panel.js:436',
      it: 'Diversita dal volto base:',
      en: 'Diversity from baseline face:',
      pt: 'Diversidade em relação ao rosto base:',
      notes: 'Glossary: diversity, baseline.',
   },
   recognition_threshold_label: {
      context: 'lab-js/analyze-panel.js:211; lab-js/analyze-panel.js:438',
      it: 'Soglia di riconoscimento:',
      en: 'Recognition threshold:',
      pt: 'Limite de reconhecimento:',
      notes: 'Glossary: recognition threshold.',
   },
   interpretation_label: {
      context: 'lab-js/analyze-panel.js:213',
      it: 'Interpretazione:',
      en: 'Interpretation:',
      pt: 'Interpretação:',
   },
   analysis_interpretation: {
      context: 'lab-js/analyze-panel.js:213',
      it: 'il tuo volto attuale e {diversity} diverso dal volto base {id}; sopra {threshold}% di diversita il sistema non ti riconosce.',
      en: 'your current face is {diversity} different from the baseline face {id}; above {threshold}% diversity, the system does not recognise you.',
      pt: 'seu rosto atual está {diversity} diferente do rosto base {id}; acima de {threshold}% de diversidade, o sistema não reconhece você.',
      notes: 'Glossary: baseline, diversity.',
   },
   analysis_explainer_age: {
      context: 'lab-js/analyze-panel.js:17',
      it: 'Eta stimata dal modello - e solo una statistica, puo sbagliare di 5-10 anni.',
      en: 'Age estimated by the model - it is only a statistic and can be wrong by 5-10 years.',
      pt: 'Idade estimada pelo modelo - é apenas uma estatística e pode errar por 5-10 anos.',
   },
   analysis_explainer_gender: {
      context: 'lab-js/analyze-panel.js:18',
      it: 'Genere predetto dal modello - addestrato su dataset con bias noti.',
      en: 'Gender predicted by the model - trained on datasets with known bias.',
      pt: 'Gênero previsto pelo modelo - treinado em conjuntos de dados com vieses conhecidos.',
      notes: 'Glossary: dataset bias.',
   },
   analysis_explainer_emotion: {
      context: 'lab-js/analyze-panel.js:19',
      it: 'Emozione dominante tra quelle che il modello distingue: happy, sad, angry, fearful, disgusted, surprised, neutral.',
      en: 'Dominant emotion among the ones the model can distinguish: happy, sad, angry, fearful, disgusted, surprised, neutral.',
      pt: 'Emoção dominante entre as que o modelo distingue: happy, sad, angry, fearful, disgusted, surprised, neutral.',
   },
   analysis_explainer_confidence: {
      context: 'lab-js/analyze-panel.js:20',
      it: 'Quanto il rilevatore e sicuro di vedere un volto nello snapshot. Sotto 50% spesso non viene rilevato nulla.',
      en: 'How sure the detector is that it sees a face in the snapshot. Below 50%, often nothing is detected.',
      pt: 'Quão seguro o detector está de ver um rosto no snapshot. Abaixo de 50%, muitas vezes nada é detectado.',
      notes: 'Glossary: detector confidence, snapshot.',
   },
   analysis_explainer_distance: {
      context: 'lab-js/analyze-panel.js:21',
      it: 'Quanto il tuo volto attuale e diverso dal volto base salvato con questo ID. Piu la percentuale e alta, meno il sistema riesce a riconoscerti.',
      en: 'How different your current face is from the baseline face saved with this ID. The higher the percentage, the less the system can recognise you.',
      pt: 'Quão diferente seu rosto atual está do rosto base salvo com este ID. Quanto maior a porcentagem, menos o sistema consegue reconhecer você.',
      notes: 'Glossary: baseline face.',
   },
   analysis_explainer_threshold: {
      context: 'lab-js/analyze-panel.js:22',
      it: 'Sopra questa percentuale di diversita il sistema non ti riconosce piu. Sotto, si.',
      en: 'Above this diversity percentage, the system no longer recognises you. Below it, it does.',
      pt: 'Acima desta porcentagem de diversidade, o sistema não reconhece mais você. Abaixo dela, reconhece.',
      notes: 'Glossary: diversity threshold.',
   },
   analysis_explainer_embedder: {
      context: 'lab-js/analyze-panel.js:23',
      it: 'Il motore 3D usa una scala diversa (cosine similarity, 0-1, piu alto = piu simile).',
      en: 'The 3D engine uses a different scale (cosine similarity, 0-1, higher = more similar).',
      pt: 'O motor 3D usa uma escala diferente (similaridade de cosseno, 0-1, maior = mais parecido).',
      notes: 'Glossary: cosine similarity.',
   },
   analyze_error_log: {
      context: 'lab-js/analyze-panel.js:269',
      it: '[ERRORE analyze] {message}',
      en: '[analyze ERROR] {message}',
      pt: '[ERRO analyze] {message}',
   },
   report_copied_log: {
      context: 'lab-js/analyze-panel.js:230',
      it: 'Report copiato negli appunti',
      en: 'Report copied to clipboard',
      pt: 'Relatório copiado para a área de transferência',
   },
   report_copy_failed_log: {
      context: 'lab-js/analyze-panel.js:232',
      it: 'Impossibile copiare il report negli appunti',
      en: 'Could not copy the report to clipboard',
      pt: 'Não foi possível copiar o relatório para a área de transferência',
   },
   report_title_markdown: {
      context: 'lab-js/analyze-panel.js:399; lab-js/analyze-panel.js:410',
      it: '### Ghostmaxxing - Analisi del trucco',
      en: '### Ghostmaxxing - Makeup analysis',
      pt: '### Ghostmaxxing - Análise da maquiagem',
   },
   yes_value: {
      context: 'lab-js/analyze-panel.js:412',
      it: 'si',
      en: 'yes',
      pt: 'sim',
   },
   no_value: {
      context: 'lab-js/analyze-panel.js:401; lab-js/analyze-panel.js:412',
      it: 'no',
      en: 'no',
      pt: 'não',
   },
   report_face_detected_line: {
      context: 'lab-js/analyze-panel.js:401; lab-js/analyze-panel.js:412',
      it: 'Volto rilevato: {value}',
      en: 'Face detected: {value}',
      pt: 'Rosto detectado: {value}',
   },
   report_recognition_2d_heading: {
      context: 'lab-js/analyze-panel.js:403; lab-js/analyze-panel.js:426',
      it: 'Riconoscimento (face-api 2D)',
      en: 'Recognition (face-api 2D)',
      pt: 'Reconhecimento (face-api 2D)',
      notes: 'Glossary: face-api 2D.',
   },
   no_data_available: {
      context: 'lab-js/analyze-panel.js:405',
      it: 'Nessun dato disponibile.',
      en: 'No data available.',
      pt: 'Nenhum dado disponível.',
   },
   report_estimated_age_line: {
      context: 'lab-js/analyze-panel.js:416',
      it: 'Eta stimata: {value}',
      en: 'Estimated age: {value}',
      pt: 'Idade estimada: {value}',
   },
   report_predicted_gender_line: {
      context: 'lab-js/analyze-panel.js:418',
      it: 'Genere predetto: {value}',
      en: 'Predicted gender: {value}',
      pt: 'Gênero previsto: {value}',
   },
   report_dominant_emotion_line: {
      context: 'lab-js/analyze-panel.js:420',
      it: 'Emozione dominante: {value}',
      en: 'Dominant emotion: {value}',
      pt: 'Emoção dominante: {value}',
   },
   report_detection_confidence_line: {
      context: 'lab-js/analyze-panel.js:422',
      it: 'Confidence detection: {value}',
      en: 'Detection confidence: {value}',
      pt: 'Confiança da detecção: {value}',
      notes: 'Glossary: detection confidence.',
   },
   no_baseline_face_database: {
      context: 'lab-js/analyze-panel.js:432',
      it: 'Nessun volto base nel database.',
      en: 'No baseline face in the database.',
      pt: 'Nenhum rosto base no banco de dados.',
      notes: 'Glossary: baseline face.',
   },
   report_match_with_id_line: {
      context: 'lab-js/analyze-panel.js:434',
      it: 'Match con ID: {value}',
      en: 'Match with ID: {value}',
      pt: 'Correspondência com ID: {value}',
      notes: 'Glossary: match.',
   },
   report_diversity_line: {
      context: 'lab-js/analyze-panel.js:436',
      it: 'Diversita dal volto base: {value}',
      en: 'Diversity from baseline face: {value}',
      pt: 'Diversidade em relação ao rosto base: {value}',
      notes: 'Glossary: diversity, baseline.',
   },
   report_recognition_threshold_line: {
      context: 'lab-js/analyze-panel.js:438',
      it: 'Soglia di riconoscimento: {value}',
      en: 'Recognition threshold: {value}',
      pt: 'Limite de reconhecimento: {value}',
      notes: 'Glossary: recognition threshold.',
   },
   report_status_line: {
      context: 'lab-js/analyze-panel.js:440',
      it: 'Stato: {value}',
      en: 'Status: {value}',
      pt: 'Estado: {value}',
   },
   report_embedder_3d_heading: {
      context: 'lab-js/analyze-panel.js:444',
      it: 'Embedder 3D (MediaPipe)',
      en: '3D Embedder (MediaPipe)',
      pt: 'Embedder 3D (MediaPipe)',
      notes: 'Glossary: Embedder, MediaPipe.',
   },
   report_cosine_similarity_line: {
      context: 'lab-js/analyze-panel.js:447; lab-js/analyze-panel.js:449',
      it: 'Cosine similarity con ID {id}: {value}',
      en: 'Cosine similarity with ID {id}: {value}',
      pt: 'Similaridade de cosseno com ID {id}: {value}',
      notes: 'Glossary: cosine similarity.',
   },
   no_embedding_data_available: {
      context: 'lab-js/analyze-panel.js:451',
      it: 'Nessun dato embedding disponibile.',
      en: 'No embedding data available.',
      pt: 'Nenhum dado de embedding disponível.',
      notes: 'Glossary: embedding.',
   },
   image_copied_log: {
      context: 'lab-js/export-makeup.js:49',
      it: 'Immagine con referto diagnostico copiata negli appunti!',
      en: 'Image with diagnostic report copied to clipboard!',
      pt: 'Imagem com relatório de diagnóstico copiada para a área de transferência!',
   },
   image_shared_log: {
      context: 'lab-js/export-makeup.js:59',
      it: 'Immagine condivisa con successo!',
      en: 'Image shared successfully!',
      pt: 'Imagem compartilhada com sucesso!',
   },
   image_copy_unavailable_log: {
      context: 'lab-js/export-makeup.js:62',
      it: 'Impossibile copiare l\'immagine (permessi mancanti o Share API non supportata).',
      en: 'Could not copy the image (missing permissions or Share API not supported).',
      pt: 'Não foi possível copiar a imagem (permissões ausentes ou Share API não suportada).',
      notes: 'Glossary: Share API.',
   },
   image_copy_error_log: {
      context: 'lab-js/export-makeup.js:66',
      it: 'Errore durante la copia. Forse manca il permesso nel browser?',
      en: 'Error while copying. Maybe the browser permission is missing?',
      pt: 'Erro ao copiar. Talvez falte a permissão no navegador?',
   },
   params_heading: {
      context: 'lab-js/plugins3d-loader.js:373',
      it: 'Parametri - {name}',
      en: 'Parameters - {name}',
      pt: 'Parâmetros - {name}',
   },
   capture_thumbnail_video_required_error: {
      context: 'lab-js/face-thumbnails.js:154',
      it: 'captureThumbnail: elemento video richiesto.',
      en: 'captureThumbnail: video element is required.',
      pt: 'captureThumbnail: elemento de vídeo obrigatório.',
   },
   capture_thumbnail_invalid_box_error: {
      context: 'lab-js/face-thumbnails.js:156',
      it: 'captureThumbnail: riquadro volto non valido.',
      en: 'captureThumbnail: invalid face box.',
      pt: 'captureThumbnail: caixa de rosto inválida.',
   },
   capture_thumbnail_frame_not_ready_error: {
      context: 'lab-js/face-thumbnails.js:162',
      it: 'captureThumbnail: frame video non pronto.',
      en: 'captureThumbnail: video frame not ready.',
      pt: 'captureThumbnail: quadro de vídeo não pronto.',
   },
   capture_thumbnail_context_error: {
      context: 'lab-js/face-thumbnails.js:181',
      it: 'captureThumbnail: contesto 2d non disponibile.',
      en: 'captureThumbnail: 2d context unavailable.',
      pt: 'captureThumbnail: contexto 2d indisponível.',
   },
   uv_path_required_error: {
      context: 'lab-js/ghostyle3d-uv-renderer.js:25',
      it: '[uv-renderer] uvPath obbligatorio',
      en: '[uv-renderer] uvPath is required',
      pt: '[uv-renderer] uvPath obrigatório',
   },
   media_devices_unavailable_error: {
      context: 'lab-js/camera.js:53',
      it: 'mediaDevices unavailable (insecure context?)',
      en: 'mediaDevices unavailable (insecure context?)',
      pt: 'mediaDevices unavailable (insecure context?)',
   },
   plugins3d_not_initialized_error: {
      context: 'lab-js/plugins3d-loader.js:92',
      it: '[plugins3d] initPlugins3dLoader() non chiamato',
      en: '[plugins3d] initPlugins3dLoader() not called',
      pt: '[plugins3d] initPlugins3dLoader() não chamado',
   },
   plugins3d_missing_dom_error: {
      context: 'lab-js/plugins3d-loader.js:537',
      it: '[plugins3d] elementi DOM mancanti',
      en: '[plugins3d] missing DOM elements',
      pt: '[plugins3d] elementos DOM ausentes',
   },
   canvas_2d_context_error: {
      context: 'lab-js/export-makeup.js:178',
      it: 'Impossibile creare il contesto canvas 2D.',
      en: 'Could not create 2D canvas context.',
      pt: 'Não foi possível criar o contexto canvas 2D.',
   },
   console_get_face_embedding_error: {
      context: 'lab-js/engine-3d.js:115',
      it: '[getFaceEmbedding]',
      en: '[getFaceEmbedding]',
      pt: '[getFaceEmbedding]',
   },
   console_uv_load_error: {
      context: 'lab-js/ghostyle3d-uv-renderer.js:58',
      it: '[uv-renderer] errore caricamento UV:',
      en: '[uv-renderer] UV loading error:',
      pt: '[uv-renderer] erro ao carregar UV:',
   },
   uv_map_loaded_log: {
      context: 'lab-js/ghostyle3d-uv-renderer.js:55',
      it: 'UV map caricata ({landmarks} landmark, {triangles} triangoli)',
      en: 'UV map loaded ({landmarks} landmarks, {triangles} triangles)',
      pt: 'Mapa UV carregado ({landmarks} landmarks, {triangles} triângulos)',
      notes: 'Glossary: UV map, landmarks, triangles.',
   },
   uv_map_load_error_log: {
      context: 'lab-js/ghostyle3d-uv-renderer.js:59',
      it: 'Errore caricamento UV map: {message}',
      en: 'Error loading UV map: {message}',
      pt: 'Erro ao carregar mapa UV: {message}',
      notes: 'Glossary: UV map.',
   },
   console_uv_paint_error: {
      context: 'lab-js/ghostyle3d-uv-renderer.js:110',
      it: '[uv-renderer] errore nel dipingere il Ghostyle:',
      en: '[uv-renderer] Ghostyle paint error:',
      pt: '[uv-renderer] erro ao pintar o Ghostyle:',
   },
   console_detection_error: {
      context: 'lab-js/engine.js:46',
      it: '[detectFaceInCam]',
      en: '[detectFaceInCam]',
      pt: '[detectFaceInCam]',
   },
   console_resized_detection_missing: {
      context: 'lab-js/engine.js:96',
      it: 'resized.detection non disponibile:',
      en: 'resized.detection unavailable:',
      pt: 'resized.detection indisponível:',
   },
   console_composite_detection_error: {
      context: 'lab-js/engine.js:121',
      it: '[compositeAndDetect]',
      en: '[compositeAndDetect]',
      pt: '[compositeAndDetect]',
   },
   console_clipboard_fallback: {
      context: 'lab-js/export-makeup.js:53',
      it: 'Clipboard write fallito, provo fallback',
      en: 'Clipboard write failed, trying fallback',
      pt: 'Falha ao escrever na área de transferência, tentando alternativa',
   },
   console_share_failed: {
      context: 'lab-js/export-makeup.js:62',
      it: 'Share failed',
      en: 'Share failed',
      pt: 'Compartilhamento falhou',
   },
   console_bbox_overlay_missing: {
      context: 'lab-js/bbox-overlay.js:121',
      it: '[bbox-overlay] #bboxOverlay o #overlay mancante, init saltato',
      en: '[bbox-overlay] missing #bboxOverlay or #overlay, skipping init',
      pt: '[bbox-overlay] #bboxOverlay ou #overlay ausente, init ignorado',
   },
   overlay_face_detected_label: {
      context: 'lab-js/bbox-overlay.js:558',
      it: 'volto rilevato',
      en: 'face detected',
      pt: 'rosto detectado',
   },
   overlay_estimated_age_label: {
      context: 'lab-js/bbox-overlay.js:559',
      it: 'eta stimata: {age}',
      en: 'estimated age: {age}',
      pt: 'idade estimada: {age}',
   },
   overlay_estimated_gender_label: {
      context: 'lab-js/bbox-overlay.js:560',
      it: 'genere stimato: {gender}',
      en: 'estimated gender: {gender}',
      pt: 'gênero estimado: {gender}',
   },
   console_mediapipe_events_missing: {
      context: 'lab-js/mediapipe-loop.js:68',
      it: '[mediapipe-loop] gstmxx.events non trovato, skip init',
      en: '[mediapipe-loop] gstmxx.events not found, skipping init',
      pt: '[mediapipe-loop] gstmxx.events não encontrado, init ignorado',
   },
   console_mediapipe_video_missing: {
      context: 'lab-js/mediapipe-loop.js:73',
      it: '[mediapipe-loop] #video non trovato, skip init',
      en: '[mediapipe-loop] #video not found, skipping init',
      pt: '[mediapipe-loop] #video não encontrado, init ignorado',
   },
   console_mediapipe_init_error: {
      context: 'lab-js/mediapipe-loop.js:88',
      it: '[mediapipe-loop] errore init:',
      en: '[mediapipe-loop] init error:',
      pt: '[mediapipe-loop] erro de init:',
   },
   mediapipe_load_error_log: {
      context: 'lab-js/mediapipe-loop.js:90',
      it: 'Errore caricamento MediaPipe: {message}',
      en: 'Error loading MediaPipe: {message}',
      pt: 'Erro ao carregar MediaPipe: {message}',
      notes: 'Glossary: MediaPipe.',
   },
   mediapipe_ready_log: {
      context: 'lab-js/mediapipe-loop.js:99',
      it: 'MediaPipe FaceLandmarker pronto (478 landmark 3D)',
      en: 'MediaPipe FaceLandmarker ready (478 3D landmarks)',
      pt: 'MediaPipe FaceLandmarker pronto (478 landmarks 3D)',
      notes: 'Glossary: MediaPipe FaceLandmarker, 3D landmarks.',
   },
   console_mediapipe_tick_error: {
      context: 'lab-js/mediapipe-loop.js:138',
      it: '[mediapipe-loop] errore tick:',
      en: '[mediapipe-loop] tick error:',
      pt: '[mediapipe-loop] erro de tick:',
   },
   console_lab_ui_bus_missing: {
      context: 'lab-js/lab-ui.js:380',
      it: '[lab-ui] state.gstmxxEvents non trovato — readout/effect mirroring disabilitati',
      en: '[lab-ui] state.gstmxxEvents not found — readout/effect mirroring disabled',
      pt: '[lab-ui] state.gstmxxEvents não encontrado — readout/espelhamento de efeito desativados',
   },
   console_auto_find_tick_error: {
      context: 'lab-js/auto-find-loop.js:116',
      it: '[auto-find-loop] tick error:',
      en: '[auto-find-loop] tick error:',
      pt: '[auto-find-loop] erro de tick:',
   },
   loader_page_title: {
      context: 'loader.html:7',
      it: 'Video Analyser — Ghostmaxxing',
      en: 'Video Analyser — Ghostmaxxing',
      pt: 'Video Analyser — Ghostmaxxing',
   },
   loader_meta_description: {
      context: 'loader.html:8',
      it: 'Strumento interno Ghostmaxxing per testare video MP4 locali di makeup contro i motori facciali 2D e 3D.',
      en: 'Internal Ghostmaxxing tool for testing local MP4 makeup videos against the 2D and 3D face engines.',
      pt: 'Ferramenta interna do Ghostmaxxing para testar vídeos MP4 locais de maquiagem contra os motores faciais 2D e 3D.',
      notes: 'Glossary: MP4, face engines, 2D, 3D.',
   },
   loader_wordmark_label: {
      context: 'loader.html:19',
      it: 'Homepage Ghostmaxxing',
      en: 'Ghostmaxxing homepage',
      pt: 'Página inicial Ghostmaxxing',
   },
   loader_subtitle: {
      context: 'loader.html:24',
      it: 'Video Analyser',
      en: 'Video Analyser',
      pt: 'Video Analyser',
   },
   loader_loading_models_status: {
      context: 'loader.html:32',
      it: 'caricamento modelli',
      en: 'loading models',
      pt: 'carregando modelos',
   },
   loader_title: {
      context: 'loader.html:37',
      it: 'Video Analyser',
      en: 'Video Analyser',
      pt: 'Video Analyser',
   },
   loader_stage_label: {
      context: 'loader.html:39',
      it: 'Carica e riproduci video',
      en: 'Load and play video',
      pt: 'Carregar e reproduzir vídeo',
   },
   loader_placeholder: {
      context: 'loader.html:41',
      it: 'Seleziona un video MP4 locale per iniziare.',
      en: 'Select a local MP4 video to begin.',
      pt: 'Selecione um vídeo MP4 local para começar.',
      notes: 'Glossary: MP4.',
   },
   loader_load_mp4: {
      context: 'loader.html:50',
      it: 'Carica MP4',
      en: 'Load MP4',
      pt: 'Carregar MP4',
      notes: 'Glossary: MP4.',
   },
   loader_timeline_label: {
      context: 'loader.html:53',
      it: 'Avanzamento video',
      en: 'Video progress',
      pt: 'Progresso do vídeo',
   },
   loader_actions_label: {
      context: 'loader.html:63',
      it: 'Azioni volto',
      en: 'Face actions',
      pt: 'Ações de rosto',
   },
   loader_record_face_button: {
      context: 'loader.html:64; lab-js/loader.js:250',
      it: 'Registra volto',
      en: 'Record face',
      pt: 'Gravar rosto',
   },
   loader_seek_face_button: {
      context: 'loader.html:65; lab-js/loader.js:303',
      it: 'Cerca volto',
      en: 'Seek face',
      pt: 'Buscar rosto',
   },
   loader_faces_in_memory: {
      context: 'loader.html:67',
      it: 'Volti in memoria',
      en: 'Faces in memory',
      pt: 'Rostos na memória',
   },
   loader_face_distance_above: {
      en: "The face-api distance is above the {threshold} threshold.",
      it: "La distanza face-api è superiore alla soglia di {threshold}.",
      pt: "A distância face-api está acima do limiar de {threshold}.",
   },
   loader_face_distance_match: {
      en: "The face-api distance is at or below the {threshold} threshold.",
      it: "La distanza face-api è uguale o inferiore alla soglia di {threshold}.",
      pt: "A distância face-api está no limiar de {threshold} ou abaixo dele.",
   },
   realtime_distance_match: {
      en: "Above the noise floor, at or below 0.60. The model still matches the face.",
      it: "Sopra il livello di rumore, a 0,60 o meno. Il modello riconosce ancora il volto.",
      pt: "Acima do nível de ruído, a 0,60 ou menos. O modelo ainda reconhece o rosto.",
   },
   loader_2d_threshold: {
      context: 'loader.html:71',
      it: 'Soglia 2D',
      en: '2D threshold',
      pt: 'Limiar 2D',
      notes: 'Glossary: threshold, 2D.',
   },
   loader_log_label: {
      context: 'loader.html:78',
      it: 'Registro attività pulsanti',
      en: 'Button activity log',
      pt: 'Registro de atividade dos botões',
   },
   loader_activity_log_title: {
      context: 'loader.html:80',
      it: 'Registro attività',
      en: 'Activity log',
      pt: 'Registro de atividade',
   },
   loader_activity_log_description: {
      context: 'loader.html:81',
      it: 'Ogni voce viene catturata al timestamp video esatto in cui è stato premuto il pulsante.',
      en: 'Each entry is captured at the exact video timestamp where the button was pressed.',
      pt: 'Cada entrada é capturada no timestamp exato do vídeo em que o botão foi pressionado.',
      notes: 'Glossary: timestamp.',
   },
   loader_status_action_failed: {
      context: 'lab-js/loader.js:222',
      it: 'azione fallita',
      en: 'action failed',
      pt: 'ação falhou',
   },
   loader_status_loading_faceapi: {
      context: 'lab-js/loader.js:396',
      it: 'caricamento face-api',
      en: 'loading face-api',
      pt: 'carregando face-api',
      notes: 'Glossary: face-api.',
   },
   loader_status_loading_3d_embedder: {
      context: 'lab-js/loader.js:404',
      it: 'caricamento embedder 3D',
      en: 'loading 3D embedder',
      pt: 'carregando embedder 3D',
      notes: 'Glossary: 3D embedder.',
   },
   loader_status_ready: {
      context: 'lab-js/loader.js:474',
      it: 'pronto',
      en: 'ready',
      pt: 'pronto',
   },
   loader_status_model_load_failed: {
      context: 'lab-js/loader.js:480',
      it: 'caricamento modelli fallito',
      en: 'model load failed',
      pt: 'falha ao carregar modelos',
   },
   loader_log_loaded_local_video: {
      context: 'lab-js/loader.js:428',
      it: 'Video locale caricato: {name}',
      en: 'Loaded local video: {name}',
      pt: 'Vídeo local carregado: {name}',
   },
   loader_ready_log: {
      context: 'lab-js/loader.js:475',
      it: 'Loader pronto. Seleziona un MP4 e premi Registra volto o Cerca volto.',
      en: 'Loader ready. Select an MP4 and press Record face or Seek face.',
      pt: 'Carregador pronto. Selecione um MP4 e pressione Gravar rosto ou Buscar rosto.',
      notes: 'Glossary: MP4.',
   },
   loader_model_error_log: {
      context: 'lab-js/loader.js:481',
      it: 'Errore modelli loader: {message}',
      en: 'Loader model error: {message}',
      pt: 'Erro de modelo do carregador: {message}',
   },
   loader_action_error: {
      context: 'lab-js/loader.js:223',
      it: 'errore',
      en: 'error',
      pt: 'erro',
   },
   loader_action_record_face: {
      context: 'lab-js/loader.js:231; lab-js/loader.js:250',
      it: 'registra volto',
      en: 'record face',
      pt: 'gravar rosto',
   },
   loader_action_seek_face: {
      context: 'lab-js/loader.js:286; lab-js/loader.js:303',
      it: 'cerca volto',
      en: 'seek face',
      pt: 'buscar rosto',
   },
   loader_chip_pressed: {
      context: 'lab-js/loader.js:146',
      it: 'premuto',
      en: 'pressed',
      pt: 'pressionado',
   },
   loader_chip_video: {
      context: 'lab-js/loader.js:147',
      it: 'video',
      en: 'video',
      pt: 'vídeo',
   },
   loader_no_face_result: {
      context: 'lab-js/loader.js:233; lab-js/loader.js:288',
      it: 'nessun volto rilevato',
      en: 'no face detected',
      pt: 'nenhum rosto detectado',
   },
   loader_no_2d_face_message: {
      context: 'lab-js/loader.js:234; lab-js/loader.js:289',
      it: 'Nessuna rilevazione 2D face-api era disponibile in questo frame.',
      en: 'No 2D face-api detection was available at this frame.',
      pt: 'Nenhuma detecção 2D do face-api estava disponível neste frame.',
      notes: 'Glossary: 2D, face-api, frame.',
   },
   homepage_wordmark_label: {
      context: 'index.html:27',
      it: 'Prototipo homepage Ghostmaxxing',
      en: 'Ghostmaxxing homepage prototype',
      pt: 'Protótipo da página inicial Ghostmaxxing',
   },
   homepage_subtitle: {
      context: 'index.html:32',
      it: 'Un laboratorio pubblico per testare il camouflage contro il riconoscimento facciale',
      en: 'A public lab for testing face-recognition camouflage',
      pt: 'Um laboratório público para testar camuflagem contra reconhecimento facial',
      notes: 'Glossary: face recognition, camouflage.',
   },
   prototype_navigation_label: {
      context: 'index.html:36',
      it: 'Navigazione del prototipo',
      en: 'Prototype navigation',
      pt: 'Navegação do protótipo',
   },
   research_references_link: {
      context: 'index.html:37',
      it: 'Riferimenti di ricerca',
      en: 'Research References',
      pt: 'Referências de pesquisa',
   },
   vision_about_link: {
      context: 'index.html:38',
      it: 'Visione e informazioni',
      en: 'Vision & About',
      pt: 'Visão e informações',
   },
   leak_to_us_link_html: {
      context: 'index.html:39',
      it: 'Come fare <i>leak</i> a noi<span aria-hidden="true">↗</span>',
      en: 'How to <i>leak</i> to us<span aria-hidden="true">↗</span>',
      pt: 'Como fazer <i>leak</i> para nós<span aria-hidden="true">↗</span>',
      notes: 'Glossary: leak.',
   },
   hero_title_html: {
      context: 'index.html:46',
      it: 'Disturba<br>la lettura.',
      en: 'Disrupt<br>the read.',
      pt: 'Interrompa<br>a leitura.',
   },
   homepage_lead: {
      context: 'index.html:47',
      it: 'Ghostmaxxing è una web app in tempo reale per testare il camouflage contro il riconoscimento facciale. Punta la fotocamera, cambia l\'aspetto del tuo volto e osserva come reagisce una pipeline locale di riconoscimento — live. Tutto gira nel tuo browser, quindi i tuoi dati restano con te.',
      en: 'Ghostmaxxing is a real-time web app for testing face-recognition camouflage. Point your camera, change how your face looks, and watch a local recognition pipeline react — live. Everything runs in your browser, so your data stays with you.',
      pt: 'Ghostmaxxing é uma web app em tempo real para testar camuflagem contra reconhecimento facial. Aponte sua câmera, mude a aparência do seu rosto e veja uma pipeline local de reconhecimento reagir — ao vivo. Tudo roda no seu navegador, então seus dados ficam com você.',
      notes: 'Glossary: face recognition, camouflage, pipeline.',
   },
   homepage_small_html: {
      context: 'index.html:50',
      it: 'Pensato per <a href="https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/">workshop</a> pratici e auto-esperimenti: verifica di persona quando un look ferma un match, nelle tue condizioni — non è una promessa che funzionerà ovunque.',
      en: 'Built for hands-on <a href="https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/">workshops</a> and self-experiments: see for yourself when a look stops a match, under your own conditions — not a promise that it will hold anywhere else.',
      pt: 'Feito para <a href="https://sindacato.nina.watch/en/blog/how-to-run-a-ghostati-workshop/">workshops</a> práticos e autoexperimentos: veja por conta própria quando um visual interrompe uma correspondência, nas suas condições — não é uma promessa de que funcionará em qualquer outro lugar.',
      notes: 'Glossary: workshops, match.',
   },
   open_lab_link_html: {
      context: 'index.html:54',
      it: 'Apri il lab <span aria-hidden="true">↗</span>',
      en: 'Open the lab <span aria-hidden="true">↗</span>',
      pt: 'Abrir o lab <span aria-hidden="true">↗</span>',
   },
   explore_further_label: {
      context: 'index.html:56',
      it: 'Esplora ancora',
      en: 'Explore further',
      pt: 'Explorar mais',
   },
   technical_documentation_link: {
      context: 'index.html:57',
      it: 'Documentazione tecnica',
      en: 'Technical documentation',
      pt: 'Documentação técnica',
      notes: 'Glossary: technical documentation.',
   },
   code_link: {
      context: 'index.html:58',
      it: 'Codice',
      en: 'Code',
      pt: 'Código',
   },
   internal_tools_label: {
      context: 'index.html',
      it: 'Strumenti interni',
      en: 'Internal tools',
      pt: 'Ferramentas internas',
   },
   video_loader_link: {
      context: 'index.html',
      it: 'Video Analyser',
      en: 'Video Analyser',
      pt: 'Video Analyser',
   },
  realtime_visualizer_link: {
      context: 'index.html',
      it: 'Makeup Inspector',
      en: 'Makeup Inspector',
      pt: 'Makeup Inspector',
   },
   homepage_hero_alt: {
      context: 'index.html:65',
      it: 'Ritratto diviso tra overlay di riconoscimento facciale e camouflage avversario.',
      en: 'Portrait split between face-recognition overlay and adversarial camouflage.',
      pt: 'Retrato dividido entre overlay de reconhecimento facial e camuflagem adversarial.',
      notes: 'Glossary: face recognition, overlay, adversarial camouflage.',
   },
   gx_reading_label: {
      en: "Recognition reading",
      it: "Lettura del riconoscimento",
      pt: "Leitura do reconhecimento",
   },
   gx_state_empty: {
      en: "No baseline yet",
      it: "Nessun riferimento",
      pt: "Sem referência",
   },
   gx_state_lost: {
      en: "Not detected with this Ghostyle",
      it: "Non rilevato con questo Ghostyle",
      pt: "Não detectado com este Ghostyle",
   },
   gx_state_lost_makeup: {
      en: "Face not detected",
      it: "Volto non rilevato",
      pt: "Rosto não detectado",
   },
   gx_state_busy: {
      en: "Testing start images…",
      it: "Prova sulle immagini…",
      pt: "Testando as imagens…",
   },
   gx_paint_label: {
      en: "Paint",
      it: "Pittura",
      pt: "Pintura",
   },
   gx_paint_title: {
      en: "Part of the face with paint",
      it: "Parte del viso con la pittura",
      pt: "Parte do rosto com pintura",
   },
   gx_mode_makeup: {
      en: "Makeup mode: reading your real face",
      it: "Modalità trucco: lettura del tuo volto reale",
      pt: "Modo maquiagem: leitura do seu rosto real",
   },
   gx_camera_label: {
      en: "Camera",
      it: "Webcam",
      pt: "Câmera",
   },
   gx_stamp_mine: {
      en: "Make it yours",
      it: "Rendilo tuo",
      pt: "Torne-o seu",
   },
   gx_stamp_next: {
      en: "Next",
      it: "Avanti",
      pt: "Próximo",
   },
   gx_directions_label: {
      en: "Directions tested with this Ghostyle",
      it: "Direzioni provate con questo Ghostyle",
      pt: "Direções testadas com este Ghostyle",
   },
   gx_direction_up: {
      en: "Up",
      it: "Su",
      pt: "Para cima",
   },
   gx_direction_left: {
      en: "Left",
      it: "Sinistra",
      pt: "Esquerda",
   },
   gx_direction_centre: {
      en: "Centre",
      it: "Centro",
      pt: "Centro",
   },
   gx_direction_right: {
      en: "Right",
      it: "Destra",
      pt: "Direita",
   },
   gx_direction_down: {
      en: "Down",
      it: "Giù",
      pt: "Para baixo",
   },
   gx_invite_purpose: {
      en: "Try virtual makeup, see what fits your face, and customize it.",
      it: "Prova il trucco virtuale, scopri cosa funziona sul tuo viso e personalizzalo.",
      pt: "Experimente maquiagem virtual, veja o que funciona no seu rosto e personalize.",
   },
   gx_invite_title: {
      en: "Start without makeup. Look at the point and keep your face centred.",
      it: "Inizia senza trucco. Guarda il punto e tieni il viso al centro.",
      pt: "Comece sem maquiagem. Olhe para o ponto e mantenha o rosto no centro.",
   },
   gx_invite_local: {
      en: "No data is sent, it only runs locally.",
      it: "Nessun dato viene inviato, tutto gira in locale.",
      pt: "Nenhum dado é enviado, tudo roda localmente.",
   },
   gx_start: {
      en: "Start camera",
      it: "Avvia la webcam",
      pt: "Iniciar câmera",
   },
   gx_skip_baseline: {
      en: "Continue without a reading",
      it: "Continua senza lettura",
      pt: "Continuar sem leitura",
   },
   gx_hint_hold: {
      en: "Hold still for two seconds.",
      it: "Resta fermo per due secondi.",
      pt: "Fique parado por dois segundos.",
   },
   gx_hint_retry: {
      en: "The reading was not steady. Trying again.",
      it: "La lettura non era stabile. Nuovo tentativo.",
      pt: "A leitura não ficou estável. Tentando de novo.",
   },
   gx_hint_detection: {
      en: "No clear face yet. Face the camera.",
      it: "Nessun volto chiaro. Guarda la webcam.",
      pt: "Nenhum rosto nítido ainda. Olhe para a câmera.",
   },
   gx_hint_scale: {
      en: "Move closer.",
      it: "Avvicinati.",
      pt: "Aproxime-se.",
   },
   gx_hint_framing: {
      en: "Move your face to the centre.",
      it: "Porta il volto al centro.",
      pt: "Leve o rosto para o centro.",
   },
   gx_hint_roll: {
      en: "Keep your head level.",
      it: "Tieni la testa dritta.",
      pt: "Mantenha a cabeça reta.",
   },
   gx_hint_yaw: {
      en: "Face the camera.",
      it: "Guarda dritto verso la webcam.",
      pt: "Olhe de frente para a câmera.",
   },
   gx_hint_dark: {
      en: "Too dark. Add light.",
      it: "Troppo buio. Aggiungi luce.",
      pt: "Muito escuro. Adicione luz.",
   },
   gx_hint_bright: {
      en: "Too bright. Reduce direct light.",
      it: "Troppa luce. Riduci la luce diretta.",
      pt: "Muito claro. Reduza a luz direta.",
   },
   gx_hint_turn: {
      en: "Good result. Turn your head slowly to test other directions.",
      it: "Buon risultato. Gira la testa lentamente per provare altre direzioni.",
      pt: "Bom resultado. Vire a cabeça devagar para testar outras direções.",
   },
   gx_coach_title: {
      en: "Swipe the picture",
      it: "Scorri l’immagine",
      pt: "Deslize a imagem",
   },
   gx_coach_right: {
      en: "Right",
      it: "Destra",
      pt: "Direita",
   },
   gx_coach_right_text: {
      en: "opens “Make it yours”: the Showroom adapts the Ghostyle to your face.",
      it: "apre “Rendilo tuo”: lo Showroom adatta il Ghostyle al tuo viso.",
      pt: "abre “Torne-o seu”: o Showroom adapta o Ghostyle ao seu rosto.",
   },
   gx_coach_left: {
      en: "Left",
      it: "Sinistra",
      pt: "Esquerda",
   },
   gx_coach_left_text: {
      en: "shows the next Ghostyle.",
      it: "mostra il Ghostyle successivo.",
      pt: "mostra o próximo Ghostyle.",
   },
   gx_coach_close: {
      en: "Got it",
      it: "Ho capito",
      pt: "Entendi",
   },
   gx_previous: {
      en: "Previous",
      it: "Precedente",
      pt: "Anterior",
   },
   gx_next: {
      en: "Next",
      it: "Avanti",
      pt: "Próximo",
   },
   gx_find: {
      en: "Find a Ghostyle by id",
      it: "Cerca un Ghostyle per id",
      pt: "Procurar um Ghostyle pelo id",
   },
   gx_find_title: {
      en: "Find a Ghostyle",
      it: "Cerca un Ghostyle",
      pt: "Procurar um Ghostyle",
   },
   gx_find_label: {
      en: "Ghostyle id",
      it: "Id del Ghostyle",
      pt: "Id do Ghostyle",
   },
   gx_find_open: {
      en: "Open",
      it: "Apri",
      pt: "Abrir",
   },
   gx_find_invalid: {
      en: "An id has 3 to 64 lower case letters, digits and hyphens.",
      it: "Un id ha da 3 a 64 lettere minuscole, cifre e trattini.",
      pt: "Um id tem de 3 a 64 letras minúsculas, algarismos e hífens.",
   },
   gx_find_missing: {
      en: "No Ghostyle has this id.",
      it: "Nessun Ghostyle ha questo id.",
      pt: "Nenhum Ghostyle tem este id.",
   },
   gx_info_open: {
      en: "Information about this Ghostyle",
      it: "Informazioni su questo Ghostyle",
      pt: "Informações sobre este Ghostyle",
   },
   gx_dock_label: {
      en: "Ghostyle actions",
      it: "Azioni sul Ghostyle",
      pt: "Ações do Ghostyle",
   },
   gx_dock_ranking: {
      en: "Ranking",
      it: "Classifica",
      pt: "Classificação",
   },
   gx_dock_mine: {
      en: "Make it yours",
      it: "Rendilo tuo",
      pt: "Torne-o seu",
   },
   gx_dock_makeup: {
      en: "Makeup",
      it: "Trucco",
      pt: "Maquiagem",
   },
   gx_dock_copy: {
      en: "Copy",
      it: "Copia",
      pt: "Copiar",
   },
   gx_dock_publish: {
      en: "Publish",
      it: "Pubblica",
      pt: "Publicar",
   },
   gx_ranking_title: {
      en: "Your ranking",
      it: "La tua classifica",
      pt: "Sua classificação",
   },
   gx_ranking_intro: {
      en: "Measured on your start images: the best result first, then the least paint.",
      it: "Misurata sulle tue immagini iniziali: prima il risultato migliore, poi la pittura minore.",
      pt: "Medida nas suas imagens iniciais: primeiro o melhor resultado, depois a menor pintura.",
   },
   gx_ranking_all: {
      en: "Measure all ({count}), about {time}",
      it: "Misura tutti ({count}), circa {time}",
      pt: "Medir todos ({count}), cerca de {time}",
   },
   gx_ranking_done: {
      en: "All Ghostyles are measured",
      it: "Tutti i Ghostyle sono misurati",
      pt: "Todos os Ghostyles foram medidos",
   },
   gx_ranking_stop: {
      en: "Stop",
      it: "Ferma",
      pt: "Parar",
   },
   gx_ranking_empty: {
      en: "No result yet. Each Ghostyle is measured on your start images after a few seconds on the screen.",
      it: "Ancora nessun risultato. Ogni Ghostyle viene misurato sulle tue immagini iniziali dopo qualche secondo sullo schermo.",
      pt: "Ainda não há resultados. Cada Ghostyle é medido nas suas imagens iniciais depois de alguns segundos na tela.",
   },
   gx_ranking_no_baseline: {
      en: "There is no ranking without the start reading. Reload the page and hold still at the start.",
      it: "Senza la lettura iniziale non c’è classifica. Ricarica la pagina e resta fermo all’inizio.",
      pt: "Sem a leitura inicial não há classificação. Recarregue a página e fique parado no início.",
   },
   gx_ranking_note: {
      en: "The results are about your face. They stay in this page and are lost when you close it.",
      it: "I risultati riguardano il tuo viso. Restano in questa pagina e si perdono quando la chiudi.",
      pt: "Os resultados são sobre o seu rosto. Ficam nesta página e se perdem quando você a fecha.",
   },
   gx_ranking_images: {
      en: "Not matched in {escaped} of {total} start images",
      it: "Non riconosciuto in {escaped} immagini iniziali su {total}",
      pt: "Não reconhecido em {escaped} de {total} imagens iniciais",
   },
   gx_ranking_live: {
      en: "Camera only: {count} directions",
      it: "Solo camera: {count} direzioni",
      pt: "Só câmera: {count} direções",
   },
   gx_ranking_paint: {
      en: "{share}% paint",
      it: "{share}% pittura",
      pt: "{share}% pintura",
   },
   gx_mine_title: {
      en: "Make it yours",
      it: "Rendilo tuo",
      pt: "Torne-o seu",
   },
   gx_mine_intro: {
      en: "The Showroom changes this Ghostyle and tests each change on your start images. You can put the phone down while it works.",
      it: "Lo Showroom modifica questo Ghostyle e prova ogni modifica sulle tue immagini iniziali. Puoi appoggiare il telefono mentre lavora.",
      pt: "O Showroom muda este Ghostyle e testa cada mudança nas suas imagens iniciais. Você pode largar o telefone enquanto ele trabalha.",
   },
   gx_mine_method: {
      en: "Search",
      it: "Ricerca",
      pt: "Busca",
   },
   gx_mine_less: {
      en: "Less paint",
      it: "Meno pittura",
      pt: "Menos pintura",
   },
   gx_mine_less_text: {
      en: "Removes paint and keeps the result.",
      it: "Toglie pittura e mantiene il risultato.",
      pt: "Tira pintura e mantém o resultado.",
   },
   gx_mine_colours: {
      en: "Colours",
      it: "Colori",
      pt: "Cores",
   },
   gx_mine_colours_text: {
      en: "Tries other colours on the same shapes.",
      it: "Prova altri colori sulle stesse forme.",
      pt: "Testa outras cores nas mesmas formas.",
   },
   gx_mine_tests: {
      en: "Tests",
      it: "Prove",
      pt: "Testes",
   },
   gx_mine_estimate: {
      en: "{tests} tests × {images} images: about {time}",
      it: "{tests} prove × {images} immagini: circa {time}",
      pt: "{tests} testes × {images} imagens: cerca de {time}",
   },
   gx_mine_start: {
      en: "Start",
      it: "Avvia",
      pt: "Iniciar",
   },
   gx_mine_stop: {
      en: "Stop",
      it: "Ferma",
      pt: "Parar",
   },
   gx_mine_progress: {
      en: "Test {tested} of {tests} · {kept} kept",
      it: "Prova {tested} di {tests} · {kept} tenute",
      pt: "Teste {tested} de {tests} · {kept} mantidos",
   },
   gx_mine_no_images: {
      en: "The search needs the start images. Reload the page, start without makeup and hold still.",
      it: "La ricerca ha bisogno delle immagini iniziali. Ricarica la pagina, inizia senza trucco e resta fermo.",
      pt: "A busca precisa das imagens iniciais. Recarregue a página, comece sem maquiagem e fique parado.",
   },
   gx_mine_no_effect: {
      en: "This Ghostyle does not hide your face on your start images. Try Colours first.",
      it: "Questo Ghostyle non nasconde il tuo viso nelle immagini iniziali. Prova prima Colori.",
      pt: "Este Ghostyle não esconde o seu rosto nas imagens iniciais. Tente primeiro Cores.",
   },
   gx_mine_none: {
      en: "No better version found in {tests} tests.",
      it: "Nessuna versione migliore trovata in {tests} prove.",
      pt: "Nenhuma versão melhor encontrada em {tests} testes.",
   },
   gx_mine_error: {
      en: "The search stopped because of an error.",
      it: "La ricerca si è fermata per un errore.",
      pt: "A busca parou por causa de um erro.",
   },
   gx_mine_better_less: {
      en: "Less paint: {before}% → {after}% of the face, with the same result or better on your start images.",
      it: "Meno pittura: {before}% → {after}% del viso, con lo stesso risultato o migliore sulle tue immagini iniziali.",
      pt: "Menos pintura: {before}% → {after}% do rosto, com o mesmo resultado ou melhor nas suas imagens iniciais.",
   },
   gx_mine_better_colours: {
      en: "Better colours: not matched in {after} of {images} start images (before: {before}).",
      it: "Colori migliori: non riconosciuto in {after} immagini iniziali su {images} (prima: {before}).",
      pt: "Cores melhores: não reconhecido em {after} de {images} imagens iniciais (antes: {before}).",
   },
   gx_mine_keep: {
      en: "Keep it",
      it: "Tienilo",
      pt: "Manter",
   },
   gx_mine_discard: {
      en: "Discard",
      it: "Scarta",
      pt: "Descartar",
   },
   gx_mine_kept: {
      en: "New Ghostyle: {name}. Publish it to share it.",
      it: "Nuovo Ghostyle: {name}. Pubblicalo per condividerlo.",
      pt: "Novo Ghostyle: {name}. Publique-o para compartilhar.",
   },
   gx_publish_sending: {
      en: "Sending…",
      it: "Invio…",
      pt: "Enviando…",
   },
   gx_publish_sent: {
      en: "Sent for a review: the shapes, the colours and the results only, no picture.",
      it: "Inviato per una revisione: solo forme, colori e risultati, nessuna immagine.",
      pt: "Enviado para revisão: só as formas, as cores e os resultados, nenhuma imagem.",
   },
   gx_publish_error: {
      en: "The Ghostyle could not be sent. Try again later.",
      it: "Non è stato possibile inviare il Ghostyle. Riprova più tardi.",
      pt: "Não foi possível enviar o Ghostyle. Tente mais tarde.",
   },
   gx_publish_in_use: {
      en: "A published Ghostyle has this id already.",
      it: "Un Ghostyle pubblicato ha già questo id.",
      pt: "Um Ghostyle publicado já tem este id.",
   },
   gx_publish_only_new: {
      en: "Publish is for a Ghostyle that you made with “Make it yours”.",
      it: "Pubblica serve per un Ghostyle che hai creato con “Rendilo tuo”.",
      pt: "Publicar é para um Ghostyle que você fez com “Torne-o seu”.",
   },
   gx_guide: {
      en: "Use Ghostyle Showroom ↗",
      it: "Usare Ghostyle Showroom ↗",
      pt: "Usar Ghostyle Showroom ↗",
   },
   gx_info_docs: {
      en: "What a Ghostyle is",
      it: "Che cos’è un Ghostyle",
      pt: "O que é um Ghostyle",
   },
   gx_info_tool: {
      en: "Made with",
      it: "Creato con",
      pt: "Feito com",
   },
   gx_info_parent: {
      en: "Made from",
      it: "Derivato da",
      pt: "Feito a partir de",
   },
   gx_info_method: {
      en: "Change",
      it: "Modifica",
      pt: "Mudança",
   },
   gx_info_author: {
      en: "Author",
      it: "Autore",
      pt: "Autor",
   },
   gx_info_created: {
      en: "Created",
      it: "Creato",
      pt: "Criado",
   },
   gx_info_source: {
      en: "Source",
      it: "Origine",
      pt: "Origem",
   },
   gx_info_source_default: {
      en: "Included with the site",
      it: "Incluso nel sito",
      pt: "Incluído no site",
   },
   gx_info_source_api: {
      en: "Loaded from the Ghostyle list",
      it: "Caricato dall’elenco dei Ghostyle",
      pt: "Carregado da lista de Ghostyles",
   },
   gx_info_source_session: {
      en: "Made in this session, not published",
      it: "Creato in questa sessione, non pubblicato",
      pt: "Feito nesta sessão, não publicado",
   },
   gx_info_measured: {
      en: "Measured result",
      it: "Risultato misurato",
      pt: "Resultado medido",
   },
   gx_info_measured_value: {
      en: "Escaped in {rate}% of test poses at threshold {threshold}",
      it: "Sfuggito nel {rate}% delle pose di test con soglia {threshold}",
      pt: "Escapou em {rate}% das poses de teste com limiar {threshold}",
   },
   gx_info_measured_showroom: {
      en: "Not matched in {rate}% of the start images of one person, threshold {threshold}",
      it: "Non riconosciuto nel {rate}% delle immagini iniziali di una persona, soglia {threshold}",
      pt: "Não reconhecido em {rate}% das imagens iniciais de uma pessoa, limiar {threshold}",
   },
   gx_info_download: {
      en: "Download .json",
      it: "Scarica .json",
      pt: "Baixar .json",
   },
   gx_time_seconds: {
      en: "{n} s",
      it: "{n} s",
      pt: "{n} s",
   },
   gx_time_minutes: {
      en: "{n} min",
      it: "{n} min",
      pt: "{n} min",
   },
   gx_copied: {
      en: "Image in clipboard",
      it: "Immagine negli appunti",
      pt: "Imagem na área de transferência",
   },
   gx_makeup_on: {
      en: "Makeup mode on. The Ghostyle is a guide and hides while your face is covered.",
      it: "Modalità trucco attiva. Il Ghostyle fa da guida e si nasconde quando il volto è coperto.",
      pt: "Modo maquiagem ativo. O Ghostyle serve de guia e some quando o rosto está coberto.",
   },
   gx_makeup_off: {
      en: "Makeup mode off.",
      it: "Modalità trucco disattivata.",
      pt: "Modo maquiagem desativado.",
   },
   gx_catalog_error: {
      en: "The Ghostyles could not be loaded.",
      it: "Impossibile caricare i Ghostyle.",
      pt: "Não foi possível carregar os Ghostyles.",
   },
   gx_link_missing: {
      en: "The linked Ghostyle was not found.",
      it: "Il Ghostyle del link non è stato trovato.",
      pt: "O Ghostyle do link não foi encontrado.",
   },
   gx_api_unavailable: {
      en: "More Ghostyles could not be loaded. Showing the included ones.",
      it: "Impossibile caricare altri Ghostyle. Restano quelli inclusi.",
      pt: "Não foi possível carregar mais Ghostyles. Mostrando os incluídos.",
   },
   gx_load_error: {
      en: "“{name}” could not be loaded.",
      it: "Impossibile caricare “{name}”.",
      pt: "Não foi possível carregar “{name}”.",
   },
   gx_draw_error: {
      en: "This Ghostyle could not be drawn.",
      it: "Impossibile disegnare questo Ghostyle.",
      pt: "Não foi possível desenhar este Ghostyle.",
   },
   gx_deck_restart: {
      en: "You have seen every Ghostyle. Starting again.",
      it: "Hai visto tutti i Ghostyle. Si ricomincia.",
      pt: "Você viu todos os Ghostyles. Recomeçando.",
   },
};

export function normalizeLocale(locale, fallback = DEFAULT_LOCALE) {
   if (!locale) return fallback;
   const short = String(locale).toLowerCase().split('-')[0];
   return supportedLocales.includes(short) ? short : fallback;
}

/**
 * Read and normalize the persisted locale.
 *
 * @returns {'it'|'en'|'pt'|null} A supported two-letter locale, or `null`
 *   when storage is unavailable, empty, or contains an unsupported value.
 */
export function getStoredLocale() {
   try {
      return normalizeLocale(localStorage.getItem(LOCALE_STORAGE_KEY), null);
   } catch {
      return null;
   }
}

export function getBrowserLocale() {
   if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
   const languages = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
   const match = languages.map((locale) => normalizeLocale(locale, null)).find(Boolean);
   return match || DEFAULT_LOCALE;
}

let currentLocale = (() => {
   if (typeof process !== 'undefined' && process.env && process.env.VITEST) return 'it';
   return getStoredLocale() || getBrowserLocale();
})();

export function getLocale() {
   return currentLocale;
}

export function setLocale(locale) {
   currentLocale = normalizeLocale(locale);
   try {
      localStorage.setItem(LOCALE_STORAGE_KEY, currentLocale);
   } catch {
      // Ignore storage failures; the active page still updates.
   }
   document.documentElement.lang = currentLocale;
   window.dispatchEvent(new CustomEvent('i18n:localeChanged', { detail: { locale: currentLocale } }));
   return currentLocale;
}

export function formatMessage(message, params = {}) {
   return String(message).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
   ));
}

export function i18n(key, locale = currentLocale, params = {}) {
   const entry = messages[key];
   if (!entry) {
      console.warn(`[i18n] Missing key: ${key}`);
      return key;
   }
   return formatMessage(entry[normalizeLocale(locale)] || entry.en, params);
}

export function t(key, params = {}) {
   return i18n(key, currentLocale, params);
}

export function applyI18n(root = document) {
   root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
   });
   root.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.dataset.i18nHtml);
   });
   root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.title = t(el.dataset.i18nTitle);
   });
   root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
   });
   root.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      el.alt = t(el.dataset.i18nAlt);
   });
   root.querySelectorAll('[data-i18n-content]').forEach((el) => {
      el.setAttribute('content', t(el.dataset.i18nContent));
   });
   document.documentElement.lang = currentLocale;
}

export function updateLocaleSelect(select, locale = currentLocale) {
   if (!select) return;
   const normalized = normalizeLocale(locale);
   const flag = localeFlags[normalized] || normalized.toUpperCase();
   select.value = normalized;
   select.dataset.localeFlag = flag;
   select.title = localeNames[normalized] || normalized;
   select.setAttribute('aria-label', `${t('language_label')}: ${select.title}`);
   const control = select.closest('.locale-control');
   if (control) {
      control.dataset.localeFlag = flag;
      const flagEl = control.querySelector('.locale-control__flag');
      if (flagEl) flagEl.textContent = flag;
   }
}

export function setupLocaleSelect(select, onChange = () => {}) {
   if (!select) return;
   select.innerHTML = '';
   select.classList.add('locale-select');
   for (const locale of supportedLocales) {
      const option = document.createElement('option');
      option.value = locale;
      option.textContent = `${localeFlags[locale]} ${localeNames[locale]}`;
      select.appendChild(option);
   }
   updateLocaleSelect(select);
   select.addEventListener('change', () => {
      const locale = setLocale(select.value);
      onChange(getLocale());
      updateLocaleSelect(select, locale);
   });
   window.addEventListener('i18n:localeChanged', (event) => {
      updateLocaleSelect(select, event.detail?.locale || currentLocale);
   });
}

export function initI18n() {
   document.documentElement.lang = currentLocale;
   applyI18n();
}
