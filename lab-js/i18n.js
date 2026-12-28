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
   fuzzer_action_open: {
      en: "Open the full report",
      it: "Apri il report completo",
      pt: "Abrir o relatório completo",
   },
   fuzzer_action_rebuild: {
      en: "Rebuild report",
      it: "Rigenera il report",
      pt: "Gerar novo relatório",
   },
   fuzzer_action_help: {
      en: "Use the saved measurements without running the tests again.",
      it: "Usa le misure salvate senza ripetere i test.",
      pt: "Usa as medições guardadas sem repetir os testes.",
   },
   fuzzer_action_pending: {
      en: "Rebuilding the report…",
      it: "Rigenerazione del report…",
      pt: "A gerar o relatório…",
   },
   fuzzer_action_ready: {
      en: "Report ready. Open it again or reload its tab.",
      it: "Report pronto. Riaprilo o ricarica la scheda.",
      pt: "Relatório pronto. Volte a abri-lo ou atualize o separador.",
   },
   fuzzer_action_failed: {
      en: "Could not rebuild the report.",
      it: "Impossibile rigenerare il report.",
      pt: "Não foi possível gerar o relatório.",
   },
   fuzzer_report_video: {
      en: "Your video",
      it: "Il tuo video",
      pt: "O seu vídeo",
   },
   fuzzer_report_motion: {
      en: "How did your head move?",
      it: "Come hai mosso la testa?",
      pt: "Como moveu a cabeça?",
   },
   fuzzer_report_replay: {
      en: "Replay video",
      it: "Riproduci il video",
      pt: "Reproduzir o vídeo",
   },
   fuzzer_report_previous: {
      en: "Previous sample",
      it: "Campione precedente",
      pt: "Amostra anterior",
   },
   fuzzer_report_next: {
      en: "Next sample",
      it: "Campione successivo",
      pt: "Amostra seguinte",
   },
   fuzzer_report_replay_samples: {
      en: "Replay samples",
      it: "Riproduci i campioni",
      pt: "Reproduzir as amostras",
   },
   fuzzer_report_pause: {
      en: "Pause samples",
      it: "Pausa sui campioni",
      pt: "Pausar as amostras",
   },
   fuzzer_report_show: {
      en: "Show all {n} samples",
      it: "Mostra tutti i campioni ({n})",
      pt: "Mostrar todas as amostras ({n})",
   },
   fuzzer_report_hide: {
      en: "Hide samples",
      it: "Nascondi i campioni",
      pt: "Ocultar as amostras",
   },
   fuzzer_report_details: {
      en: "Video and analysis details",
      it: "Dettagli sul video e sull’analisi",
      pt: "Detalhes do vídeo e da análise",
   },
   fuzzer_report_results: {
      en: "What happened to each picture?",
      it: "Cosa è successo a ogni foto?",
      pt: "O que aconteceu a cada fotografia?",
   },
   fuzzer_report_all: {
      en: "All recipes ({n})",
      it: "Tutte le ricette ({n})",
      pt: "Todas as receitas ({n})",
   },
   fuzzer_report_existing: {
      en: "Existing Ghostyles",
      it: "Ghostyle esistenti",
      pt: "Ghostyles existentes",
   },
   fuzzer_report_patterns: {
      en: "Patterns",
      it: "Trucchi",
      pt: "Padrões",
   },
   fuzzer_report_model: {
      en: "Model",
      it: "Modello",
      pt: "Modelo",
   },
   fuzzer_report_board: {
      en: "Which patterns worked on more samples?",
      it: "Quali trucchi hanno funzionato su più campioni?",
      pt: "Que padrões funcionaram em mais amostras?",
   },
   fuzzer_report_stopped: {
      en: "include trials stopped early",
      it: "includi le prove interrotte",
      pt: "incluir testes interrompidos",
   },
   fuzzer_report_selected: {
      en: "Selected pattern",
      it: "Trucco selezionato",
      pt: "Padrão selecionado",
   },
   fuzzer_report_when: {
      en: "When did the model recognise you?",
      it: "Quando ti ha riconosciuto il modello?",
      pt: "Quando é que o modelo o reconheceu?",
   },
   fuzzer_report_posemap: {
      en: "Which head positions made a difference?",
      it: "Quali posizioni della testa hanno fatto la differenza?",
      pt: "Que posições da cabeça fizeram a diferença?",
   },
   fuzzer_report_matrix: {
      en: "Which poses were hardest to disguise?",
      it: "In quali pose è stato più difficile evitare il riconoscimento?",
      pt: "Em que poses foi mais difícil evitar o reconhecimento?",
   },
   fuzzer_report_properties: {
      en: "How do pattern properties relate to the scores?",
      it: "Che relazione c’è tra le proprietà del trucco e i risultati?",
      pt: "Como se relacionam as propriedades do padrão com os resultados?",
   },
   fuzzer_report_outcomes: {
      en: "Why did each pattern escape?",
      it: "Perché ogni trucco ha evitato il riconoscimento?",
      pt: "Porque é que cada padrão evitou o reconhecimento?",
   },
   fuzzer_report_compare: {
      en: "Compare patterns over time",
      it: "Confronta i trucchi nel tempo",
      pt: "Comparar padrões ao longo do tempo",
   },
   fuzzer_report_final: {
      en: "Which patterns also held up in their weakest pose?",
      it: "Quali trucchi hanno funzionato anche nella posa peggiore?",
      pt: "Que padrões funcionaram mesmo na pior pose?",
   },
   fuzzer_report_match: {
      en: "Match",
      it: "Corrispondenza",
      pt: "Correspondência",
   },
   fuzzer_report_near: {
      en: "No match, near the line",
      it: "Nessuna corrispondenza, vicino alla soglia",
      pt: "Sem correspondência, perto do limiar",
   },
   fuzzer_report_far: {
      en: "No match",
      it: "Nessuna corrispondenza",
      pt: "Sem correspondência",
   },
   fuzzer_report_absent: {
      en: "No face found",
      it: "Nessun volto trovato",
      pt: "Nenhum rosto encontrado",
   },
   fuzzer_report_missing: {
      en: "No measurement",
      it: "Nessuna misura",
      pt: "Sem medição",
   },
   fuzzer_report_candidates: {
      en: "Research candidate",
      it: "Candidata per la ricerca",
      pt: "Candidata à investigação",
   },
   fuzzer_report_original: {
      en: "Original video",
      it: "Video originale",
      pt: "Vídeo original",
   },
   fuzzer_report_sample: {
      en: "Sample",
      it: "Campione",
      pt: "Amostra",
   },
   fuzzer_report_nearest: {
      en: "Nearest sample",
      it: "Campione più vicino",
      pt: "Amostra mais próxima",
   },
   fuzzer_report_yaw: {
      en: "Head turn",
      it: "Rotazione della testa",
      pt: "Rotação da cabeça",
   },
   fuzzer_report_pitch: {
      en: "Chin up or down",
      it: "Mento in alto o in basso",
      pt: "Queixo para cima ou para baixo",
   },
   fuzzer_report_roll: {
      en: "Head tilt",
      it: "Inclinazione della testa",
      pt: "Inclinação da cabeça",
   },
   fuzzer_report_yaw_help: {
      en: "Turn your head from side to side. A negative angle means your nose points left in the picture. A positive angle means it points right.",
      it: "Gira la testa di lato. Un angolo negativo indica che nella foto il naso punta a sinistra. Un angolo positivo indica che punta a destra.",
      pt: "Vire a cabeça para o lado. Um ângulo negativo indica que o nariz aponta para a esquerda na fotografia. Um ângulo positivo indica que aponta para a direita.",
   },
   fuzzer_report_pitch_help: {
      en: "Lift or lower your chin. Positive angles mean up. Negative angles mean down.",
      it: "Alza o abbassa il mento. Gli angoli positivi indicano il mento alzato. Quelli negativi indicano il mento abbassato.",
      pt: "Levante ou baixe o queixo. Os ângulos positivos indicam o queixo levantado. Os negativos indicam o queixo baixo.",
   },
   fuzzer_report_roll_help: {
      en: "Tilt your head towards a shoulder. A positive angle means clockwise in the picture.",
      it: "Inclina la testa verso una spalla. Un angolo positivo indica il senso orario nella foto.",
      pt: "Incline a cabeça para um ombro. Um ângulo positivo indica o sentido dos ponteiros do relógio na fotografia.",
   },
   fuzzer_report_average: {
      en: "Compare averages by recipe",
      it: "Confronta le medie per ricetta",
      pt: "Comparar as médias por receita",
   },
   fuzzer_report_time: {
      en: "Video time",
      it: "Tempo nel video",
      pt: "Tempo no vídeo",
   },
   fuzzer_report_legend: {
      en: "The Fuzzer tested each makeup pattern on selected pictures from your video.",
      it: "Il Fuzzer ha provato ogni trucco su alcune immagini selezionate dal tuo video.",
      pt: "O Fuzzer testou cada padrão de maquilhagem em imagens selecionadas do seu vídeo.",
   },
   fuzzer_report_scan: {
      en: "It grouped similar head positions and chose one picture from each group it could use. These are your samples.",
      it: "Ha raggruppato le posizioni simili della testa e scelto una foto per ogni gruppo utilizzabile. Queste foto sono i tuoi campioni.",
      pt: "Agrupou posições semelhantes da cabeça e escolheu uma imagem de cada grupo utilizável. Estas imagens são as suas amostras.",
   },
   tool_guide: {
      en: "Read the guide ↗",
      it: "Leggi la guida ↗",
      pt: "Leia o guia ↗",
   },
   projector_intro: {
      en: "Prototype. A projector shows the points of the face mesh on the face. A webcam on the projector finds the face. The camera image stays in this browser.",
      it: "Prototipo. Un proiettore mostra i punti della mesh del volto sul volto. Una webcam sul proiettore trova il volto. L'immagine della camera resta in questo browser.",
      pt: "Protótipo. Um projetor mostra os pontos da malha do rosto no rosto. Uma webcam no projetor encontra o rosto. A imagem da câmera fica neste navegador.",
   },
   projector_view: {
      en: "What the webcam sees",
      it: "Cosa vede la webcam",
      pt: "O que a webcam vê",
   },
   projector_simulated: {
      en: "What the simulated projector shows",
      it: "Cosa mostra il proiettore simulato",
      pt: "O que o projetor simulado mostra",
   },
   projector_camera: {
      en: "1. Webcam",
      it: "1. Webcam",
      pt: "1. Webcam",
   },
   projector_camera_hint: {
      en: "Fix the webcam on the projector, near the lens.",
      it: "Fissa la webcam sul proiettore, vicino all'obiettivo.",
      pt: "Fixe a webcam no projetor, perto da lente.",
   },
   projector_start_camera: {
      en: "Start camera",
      it: "Avvia la camera",
      pt: "Iniciar câmera",
   },
   projector_camera_number: {
      en: "Camera {number}",
      it: "Camera {number}",
      pt: "Câmera {number}",
   },
   projector_output: {
      en: "2. Projector",
      it: "2. Proiettore",
      pt: "2. Projetor",
   },
   projector_output_hint: {
      en: "Connect the projector as a second screen. Open the window, move it to the projector, then press F in that window for full screen.",
      it: "Collega il proiettore come secondo schermo. Apri la finestra, spostala sul proiettore, poi premi F in quella finestra per lo schermo intero.",
      pt: "Conecte o projetor como segunda tela. Abra a janela, mova-a para o projetor e pressione F nessa janela para tela cheia.",
   },
   projector_open: {
      en: "Open projector window",
      it: "Apri la finestra del proiettore",
      pt: "Abrir janela do projetor",
   },
   projector_simulate: {
      en: "Simulate the projector",
      it: "Simula il proiettore",
      pt: "Simular o projetor",
   },
   projector_window_note: {
      en: "Move this window to the projector. Press F for full screen.",
      it: "Sposta questa finestra sul proiettore. Premi F per lo schermo intero.",
      pt: "Mova esta janela para o projetor. Pressione F para tela cheia.",
   },
   projector_calibration: {
      en: "3. Calibration",
      it: "3. Calibrazione",
      pt: "3. Calibração",
   },
   projector_calibration_hint: {
      en: "Point the projector at a wall or a flat board at the distance of the face. The tool shows 16 dots and finds them with the webcam.",
      it: "Punta il proiettore su un muro o su un pannello piatto alla distanza del volto. Lo strumento mostra 16 punti e li trova con la webcam.",
      pt: "Aponte o projetor para uma parede ou uma placa plana na distância do rosto. A ferramenta mostra 16 pontos e os encontra com a webcam.",
   },
   projector_calibrate: {
      en: "Calibrate",
      it: "Calibra",
      pt: "Calibrar",
   },
   projector_delay: {
      en: "Wait for each dot (ms)",
      it: "Attesa per ogni punto (ms)",
      pt: "Espera para cada ponto (ms)",
   },
   projector_calibrating: {
      en: "Calibrating: dot {number} of {total}…",
      it: "Calibrazione: punto {number} di {total}…",
      pt: "Calibrando: ponto {number} de {total}…",
   },
   projector_calibrated: {
      en: "Calibration ready: {found} of {total} dots, mean error {error} px.",
      it: "Calibrazione pronta: {found} punti su {total}, errore medio {error} px.",
      pt: "Calibração pronta: {found} de {total} pontos, erro médio {error} px.",
   },
   projector_calibration_failed: {
      en: "Calibration failed: the webcam found {found} of {total} dots. Make the room darker, or increase the wait for each dot.",
      it: "Calibrazione fallita: la webcam ha trovato {found} punti su {total}. Rendi la stanza più buia o aumenta l'attesa per ogni punto.",
      pt: "Calibração falhou: a webcam encontrou {found} de {total} pontos. Escureça a sala ou aumente a espera para cada ponto.",
   },
   projector_calibration_stopped: {
      en: "The calibration stopped because the projector window changed. Calibrate again.",
      it: "La calibrazione si è fermata perché la finestra del proiettore è cambiata. Calibra di nuovo.",
      pt: "A calibração parou porque a janela do projetor mudou. Calibre de novo.",
   },
   projector_calibration_lost: {
      en: "The size of the projector window or of the camera image changed. Calibrate again.",
      it: "La dimensione della finestra del proiettore o dell'immagine della camera è cambiata. Calibra di nuovo.",
      pt: "O tamanho da janela do projetor ou da imagem da câmera mudou. Calibre de novo.",
   },
   projector_guide: {
      en: "4. Guide on the face",
      it: "4. Guida sul volto",
      pt: "4. Guia no rosto",
   },
   projector_guide_hint: {
      en: "The projector sends no light to the eyes. Press Space to hold the picture, and again to follow the face.",
      it: "Il proiettore non manda luce sugli occhi. Premi Spazio per bloccare l'immagine, e di nuovo per seguire il volto.",
      pt: "O projetor não envia luz aos olhos. Pressione Espaço para segurar a imagem, e de novo para seguir o rosto.",
   },
   projector_points: {
      en: "Mesh points",
      it: "Punti della mesh",
      pt: "Pontos da malha",
   },
   projector_contours: {
      en: "Face contours",
      it: "Contorni del volto",
      pt: "Contornos do rosto",
   },
   projector_hold: {
      en: "Hold (Space)",
      it: "Blocca (Spazio)",
      pt: "Segurar (Espaço)",
   },
   projector_need_camera: {
      en: "Start the camera.",
      it: "Avvia la camera.",
      pt: "Inicie a câmera.",
   },
   projector_loading: {
      en: "Loading the face model…",
      it: "Caricamento del modello del volto…",
      pt: "Carregando o modelo do rosto…",
   },
   projector_model_error: {
      en: "Could not load the face model. Load the page again.",
      it: "Impossibile caricare il modello del volto. Ricarica la pagina.",
      pt: "Não foi possível carregar o modelo do rosto. Recarregue a página.",
   },
   projector_camera_error: {
      en: "Could not start the camera. Check the camera permission of the browser.",
      it: "Impossibile avviare la camera. Controlla il permesso della camera nel browser.",
      pt: "Não foi possível iniciar a câmera. Verifique a permissão da câmera no navegador.",
   },
   projector_popup_blocked: {
      en: "The browser did not open the window. Allow pop-up windows for this page.",
      it: "Il browser non ha aperto la finestra. Consenti le finestre pop-up per questa pagina.",
      pt: "O navegador não abriu a janela. Permita janelas pop-up para esta página.",
   },
   projector_need_output: {
      en: "Open the projector window, or select the simulation.",
      it: "Apri la finestra del proiettore, o seleziona la simulazione.",
      pt: "Abra a janela do projetor, ou selecione a simulação.",
   },
   projector_need_calibration: {
      en: "Calibrate the projector.",
      it: "Calibra il proiettore.",
      pt: "Calibre o projetor.",
   },
   projector_following: {
      en: "The picture follows the face.",
      it: "L'immagine segue il volto.",
      pt: "A imagem segue o rosto.",
   },
   projector_holding: {
      en: "The picture is held. Press Space to follow the face.",
      it: "L'immagine è bloccata. Premi Spazio per seguire il volto.",
      pt: "A imagem está parada. Pressione Espaço para seguir o rosto.",
   },
   projector_no_face: {
      en: "No face found in the camera image.",
      it: "Nessun volto trovato nell'immagine della camera.",
      pt: "Nenhum rosto encontrado na imagem da câmera.",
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
      en: "Add to Saved Faces",
      it: "Aggiungi a Saved Faces",
      pt: "Adicionar a Saved Faces",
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
      en: "No saved faces to compare with.",
      it: "Nessun volto salvato con cui confrontare la foto.",
      pt: "Nenhum rosto salvo para comparar.",
   },
   transfer_reference_unavailable: {
      en: "Face descriptor unavailable.",
      it: "Descrittore del volto non disponibile.",
      pt: "Descritor facial indisponível.",
   },
   transfer_reference_matched: {
      en: "Match with saved face #{id} · distance {distance}",
      it: "Corrispondenza con il volto salvato #{id} · distanza {distance}",
      pt: "Correspondência com o rosto salvo #{id} · distância {distance}",
   },
   transfer_reference_near: {
      en: "Near saved face #{id} · distance {distance}",
      it: "Vicino al volto salvato #{id} · distanza {distance}",
      pt: "Próximo do rosto salvo #{id} · distância {distance}",
   },
   transfer_reference_far: {
      en: "Closest saved face #{id} · no match ({distance})",
      it: "Volto salvato più vicino #{id} · nessuna corrispondenza ({distance})",
      pt: "Rosto salvo mais próximo #{id} · sem correspondência ({distance})",
   },
   transfer_reference_absent: {
      en: "Face descriptor unavailable.",
      it: "Descrittore del volto non disponibile.",
      pt: "Descritor facial indisponível.",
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
   player_erase: {
      en: "Eraser",
      it: "Gomma",
      pt: "Borracha",
   },
   player_erase_nothing: {
      en: "There is no paint to erase.",
      it: "Non c’è trucco da cancellare.",
      pt: "Não há maquiagem para apagar.",
   },
   player_view: {
      en: "View",
      it: "Vista",
      pt: "Vista",
   },
   player_zoom_out: {
      en: "Zoom out",
      it: "Riduci lo zoom",
      pt: "Diminuir o zoom",
   },
   player_zoom_in: {
      en: "Zoom in",
      it: "Aumenta lo zoom",
      pt: "Aumentar o zoom",
   },
   player_zoom_reset: {
      en: "Show the whole picture",
      it: "Mostra tutta l’immagine",
      pt: "Mostrar a imagem inteira",
   },
   player_point_hint: {
      en: "Click near a point to copy its number.",
      it: "Clicca vicino a un punto per copiarne il numero.",
      pt: "Clique perto de um ponto para copiar o número dele.",
   },
   player_point_copied: {
      en: "Point {n}: number copied",
      it: "Punto {n}: numero copiato",
      pt: "Ponto {n}: número copiado",
   },
   player_point_not_copied: {
      en: "Point {n}. The browser did not copy the number.",
      it: "Punto {n}. Il browser non ha copiato il numero.",
      pt: "Ponto {n}. O navegador não copiou o número.",
   },
   player_out_of_frame: {
      en: "The camera picture is outside the frame. Select the percentage to show all of it.",
      it: "L’immagine della camera è fuori dal riquadro. Seleziona la percentuale per mostrarla tutta.",
      pt: "A imagem da câmera está fora do quadro. Selecione a porcentagem para mostrar toda a imagem.",
   },
   player_clip_no_reading: {
      en: "Clip ready, without a recognition result. To show the result, select Start reading before you record.",
      it: "Clip pronta, senza il risultato del riconoscimento. Per mostrarlo, seleziona “Avvia la lettura” prima di registrare.",
      pt: "Clipe pronto, sem o resultado do reconhecimento. Para mostrá-lo, selecione “Iniciar leitura” antes de gravar.",
   },
   player_color: {
      en: "Brush colour",
      it: "Colore del pennello",
      pt: "Cor do pincel",
   },
   player_colours: {
      en: "Ghostyle colours",
      it: "Colori del Ghostyle",
      pt: "Cores do Ghostyle",
   },
   player_colour_label: {
      en: "Colour {n}: {colour}",
      it: "Colore {n}: {colour}",
      pt: "Cor {n}: {colour}",
   },
   player_same_shapes: {
      en: "The shapes did not change. “generator” only tells the origin of the Ghostyle. The colours are in “fill” and “stroke”.",
      it: "Le forme non sono cambiate. “generator” indica solo l’origine del Ghostyle. I colori sono in “fill” e “stroke”.",
      pt: "As formas não mudaram. “generator” só indica a origem do Ghostyle. As cores estão em “fill” e “stroke”.",
   },
   player_new: {
      en: "New Ghostyle: {name}. Upload it when it is ready.",
      it: "Nuovo Ghostyle: {name}. Caricalo quando è pronto.",
      pt: "Novo Ghostyle: {name}. Envie-o quando estiver pronto.",
   },
   player_id_in_use: {
      en: "The list has a Ghostyle with the id {name}. Write another id.",
      it: "Nell’elenco c’è già un Ghostyle con id {name}. Scrivi un altro id.",
      pt: "A lista já tem um Ghostyle com o id {name}. Escreva outro id.",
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
      en: "Video",
      it: "Video",
      pt: "Vídeo",
   },
   player_upload_video: {
      en: "Upload video",
      it: "Carica video",
      pt: "Enviar vídeo",
   },
   player_discard_video: {
      en: "Discard video",
      it: "Cestina video",
      pt: "Descartar vídeo",
   },
   player_receipts: {
      en: "Video receipts",
      it: "Ricevute dei video",
      pt: "Recibos dos vídeos",
   },
   player_upload: {
      en: "Upload new Ghostyle",
      it: "Carica nuovo Ghostyle",
      pt: "Enviar novo Ghostyle",
   },
   player_upload_nothing: {
      en: "There is no new Ghostyle yet. Draw with the brush, change a colour or edit the JSON.",
      it: "Non c’è ancora un nuovo Ghostyle. Disegna con il pennello, cambia un colore o modifica il JSON.",
      pt: "Ainda não há um novo Ghostyle. Desenhe com o pincel, mude uma cor ou edite o JSON.",
   },
   player_upload_again: {
      en: "You already sent this Ghostyle. Change it to make a new one.",
      it: "Hai già inviato questo Ghostyle. Modificalo per farne uno nuovo.",
      pt: "Você já enviou este Ghostyle. Mude-o para fazer um novo.",
   },
   player_upload_invalid: {
      en: "The JSON has a problem. Correct it, then upload the Ghostyle.",
      it: "Il JSON ha un problema. Correggilo, poi carica il Ghostyle.",
      pt: "O JSON tem um problema. Corrija-o e depois envie o Ghostyle.",
   },
   player_upload_id: {
      en: "Id",
      it: "Id",
      pt: "Id",
   },
   player_upload_shapes: {
      en: "Shapes",
      it: "Forme",
      pt: "Formas",
   },
   player_upload_size: {
      en: "Size",
      it: "Peso",
      pt: "Tamanho",
   },
   player_upload_content: {
      en: "The server gets this Ghostyle file only: no picture and no data of your face.",
      it: "Il server riceve solo questo file Ghostyle: nessuna immagine e nessun dato del tuo volto.",
      pt: "O servidor recebe só este arquivo Ghostyle: nenhuma imagem e nenhum dado do seu rosto.",
   },
   player_upload_review: {
      en: "A person examines it. If it is accepted, everyone can use it in Ghostyle Showroom, and @ghostyles@ghostmaxxing.vecna.eu announces it on the Fediverse. You cannot delete it from here after you send it.",
      it: "Una persona lo esamina. Se è accettato, tutti possono usarlo in Ghostyle Showroom e @ghostyles@ghostmaxxing.vecna.eu lo annuncia sul Fediverso. Dopo l’invio non puoi cancellarlo da qui.",
      pt: "Uma pessoa o examina. Se for aceito, todos podem usá-lo no Ghostyle Showroom e @ghostyles@ghostmaxxing.vecna.eu o anuncia no Fediverso. Depois do envio, você não pode excluí-lo daqui.",
   },
   player_upload_send: {
      en: "Send for a review",
      it: "Invia per la revisione",
      pt: "Enviar para revisão",
   },
   player_upload_sent: {
      en: "Sent for a review: {name}. It is not public yet.",
      it: "Inviato per la revisione: {name}. Non è ancora pubblico.",
      pt: "Enviado para revisão: {name}. Ainda não é público.",
   },
   player_assist: {
      en: "Help for makeup",
      it: "Aiuto per il trucco",
      pt: "Ajuda para a maquiagem",
   },
   player_measure: {
      en: "Start reading",
      it: "Avvia la lettura",
      pt: "Iniciar leitura",
   },
   player_measure_cancel: {
      en: "Cancel",
      it: "Annulla",
      pt: "Cancelar",
   },
   player_measure_loading: {
      en: "Loading the recognition model…",
      it: "Caricamento del modello di riconoscimento…",
      pt: "Carregando o modelo de reconhecimento…",
   },
   player_measure_stopped: {
      en: "The reading stopped. Reload the page to try again.",
      it: "La lettura si è fermata. Ricarica la pagina per riprovare.",
      pt: "A leitura parou. Recarregue a página para tentar de novo.",
   },
   player_draw_only: {
      en: "Draw without a reading",
      it: "Disegna senza lettura",
      pt: "Desenhar sem leitura",
   },
   player_draw_only_notice: {
      en: "You can draw now. The distance needs a reading.",
      it: "Ora puoi disegnare. Per la distanza serve una lettura.",
      pt: "Agora você pode desenhar. A distância precisa de uma leitura.",
   },
   player_measure_error: {
      en: "The recognition model could not be loaded.",
      it: "Impossibile caricare il modello di riconoscimento.",
      pt: "Não foi possível carregar o modelo de reconhecimento.",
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
      en: "Match",
      it: "Corrispondenza",
      pt: "Correspondência",
   },
   lab_match_near: {
      en: "Near the threshold",
      it: "Vicino alla soglia",
      pt: "Perto do limiar",
   },
   lab_match_far: {
      en: "No match",
      it: "Nessuna corrispondenza",
      pt: "Sem correspondência",
   },
   lab_standard_none: {
      en: "Standard detection: no face found",
      it: "Individuazione standard: nessun volto trovato",
      pt: "Detecção padrão: nenhum rosto encontrado",
   },
   lab_save_no_face: {
      en: "Not saved. The standard detection found no face.",
      it: "Non salvato. L'individuazione standard non ha trovato un volto.",
      pt: "Não salvo. A detecção padrão não encontrou um rosto.",
   },
   lab_mediapipe_error: {
      en: "MediaPipe is not available: no 3D mesh and no approximate detection.",
      it: "MediaPipe non è disponibile: niente mesh 3D e niente individuazione approssimata.",
      pt: "O MediaPipe não está disponível: sem malha 3D e sem detecção aproximada.",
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
   lab_face_saved: {
      en: "Face #{id} saved",
      it: "Volto #{id} salvato",
      pt: "Rosto #{id} salvo",
   },
   lab_face_storage_error: {
      en: "Could not update saved faces.",
      it: "Impossibile aggiornare i volti salvati.",
      pt: "Não foi possível atualizar os rostos salvos.",
   },
   faces_hour: {
      en: "{hours} hour",
      it: "{hours} ora",
      pt: "{hours} hora",
   },
   faces_hours: {
      en: "{hours} hours",
      it: "{hours} ore",
      pt: "{hours} horas",
   },
   faces_storage: {
      en: "Data only saved locally, deleted automatically in {time}.",
      it: "Dati salvati solo in locale, cancellati automaticamente tra {time}.",
      pt: "Dados salvos apenas localmente, excluídos automaticamente em {time}.",
   },
   faces_storage_kept: {
      en: "Data only saved locally, until you delete it.",
      it: "Dati salvati solo in locale, finché non li cancelli.",
      pt: "Dados salvos apenas localmente, até você excluí-los.",
   },
   faces_link_face: {
      en: "Face",
      it: "Volto",
      pt: "Rosto",
   },
   faces_link_of: {
      en: "of {count}",
      it: "di {count}",
      pt: "de {count}",
   },
   faces_link_count: {
      en: "faces",
      it: "volti",
      pt: "rostos",
   },
   faces_link_count_one: {
      en: "face",
      it: "volto",
      pt: "rosto",
   },
   faces_link_title: {
      en: "Open Saved Faces in a new window.",
      it: "Apri Saved Faces in una nuova finestra.",
      pt: "Abrir Saved Faces em uma nova janela.",
   },
   faces_link_none: {
      en: "The saved faces are not in use here.",
      it: "I volti salvati non sono in uso qui.",
      pt: "Os rostos salvos não estão em uso aqui.",
   },
   faces_hint: {
      en: "Select a face to use it in the tools. Double-click the face in use to delete it.",
      it: "Seleziona un volto per usarlo negli strumenti. Fai doppio click sul volto in uso per cancellarlo.",
      pt: "Selecione um rosto para usá-lo nas ferramentas. Clique duas vezes no rosto em uso para excluí-lo.",
   },
   faces_hint_empty: {
      en: "No saved faces. Start a tool and select + to take one.",
      it: "Nessun volto salvato. Avvia uno strumento e seleziona + per prenderne uno.",
      pt: "Nenhum rosto salvo. Inicie uma ferramenta e selecione + para capturar um.",
   },
   faces_limit: {
      en: "Delete automatically after",
      it: "Cancella automaticamente dopo",
      pt: "Excluir automaticamente após",
   },
   faces_limit_never: {
      en: "Do not delete",
      it: "Non cancellare",
      pt: "Não excluir",
   },
   faces_list: {
      en: "Faces in this browser",
      it: "Volti in questo browser",
      pt: "Rostos neste navegador",
   },
   faces_new: {
      en: "New face",
      it: "Nuovo volto",
      pt: "Novo rosto",
   },
   faces_new_text: {
      en: "The next tool that you start takes a new face.",
      it: "Il prossimo strumento che avvii prende un nuovo volto.",
      pt: "A próxima ferramenta que você iniciar pega um novo rosto.",
   },
   faces_new_title: {
      en: "Take a new face. The other saved faces stay.",
      it: "Prendi un volto nuovo. Gli altri volti salvati restano.",
      pt: "Capture um novo rosto. Os outros rostos salvos ficam.",
   },
   faces_in_use: {
      en: "In use",
      it: "In uso",
      pt: "Em uso",
   },
   faces_left: {
      en: "{time} left",
      it: "Cancellato tra {time}",
      pt: "Excluído em {time}",
   },
   faces_kept: {
      en: "Kept",
      it: "Conservato",
      pt: "Mantido",
   },
   faces_deleting: {
      en: "Deleting #{id}",
      it: "Cancello #{id}",
      pt: "Excluindo #{id}",
   },
   faces_deleting_cancel: {
      en: "Click to cancel",
      it: "Clicca per annullare",
      pt: "Clique para cancelar",
   },
   faces_deleted: {
      en: "Face #{id} is deleted.",
      it: "Il volto #{id} è cancellato.",
      pt: "O rosto #{id} foi excluído.",
   },
   faces_not_deleted: {
      en: "Face #{id} is not deleted.",
      it: "Il volto #{id} non è cancellato.",
      pt: "O rosto #{id} não foi excluído.",
   },
   faces_state_used: {
      en: "Face #{id} in use",
      it: "Volto #{id} in uso",
      pt: "Rosto #{id} em uso",
   },
   faces_state_none: {
      en: "No face in use",
      it: "Nessun volto in uso",
      pt: "Nenhum rosto em uso",
   },
   faces_face: {
      en: "Face #{id}",
      it: "Volto #{id}",
      pt: "Rosto #{id}",
   },
   faces_name: {
      en: "Name",
      it: "Nome",
      pt: "Nome",
   },
   faces_saved_at: {
      en: "Saved",
      it: "Salvato",
      pt: "Salvo",
   },
   faces_source_tool: {
      en: "Tool",
      it: "Strumento",
      pt: "Ferramenta",
   },
   faces_source_how: {
      en: "How",
      it: "Come",
      pt: "Como",
   },
   faces_source_automatic: {
      en: "Automatic, at the start of the tool",
      it: "Automatico, all'avvio dello strumento",
      pt: "Automático, no início da ferramenta",
   },
   faces_source_manual: {
      en: "Saved by a person",
      it: "Salvato da una persona",
      pt: "Salvo por uma pessoa",
   },
   faces_source_input: {
      en: "Input",
      it: "Origine",
      pt: "Entrada",
   },
   faces_source_camera: {
      en: "Camera",
      it: "Camera",
      pt: "Câmera",
   },
   faces_source_photo: {
      en: "Photo",
      it: "Foto",
      pt: "Foto",
   },
   faces_source_reading: {
      en: "Reading",
      it: "Lettura",
      pt: "Leitura",
   },
   faces_source_frames: {
      en: "{frames} images, spread {spread}",
      it: "{frames} immagini, dispersione {spread}",
      pt: "{frames} imagens, dispersão {spread}",
   },
   faces_start_images: {
      en: "Start images",
      it: "Immagini iniziali",
      pt: "Imagens iniciais",
   },
   faces_unknown: {
      en: "Not known",
      it: "Non noto",
      pt: "Não conhecido",
   },
   faces_keep: {
      en: "Keep this face until I delete it",
      it: "Conserva questo volto finché non lo cancello",
      pt: "Manter este rosto até eu excluí-lo",
   },
   faces_download: {
      en: "Download .json",
      it: "Scarica .json",
      pt: "Baixar .json",
   },
   faces_download_title: {
      en: "The file has the descriptor of the face and its source. It has no image.",
      it: "Il file ha il descrittore del volto e la sua origine. Non ha immagini.",
      pt: "O arquivo tem o descritor do rosto e a sua origem. Não tem imagens.",
   },
   faces_delete: {
      en: "Delete",
      it: "Cancella",
      pt: "Excluir",
   },
   faces_captures: {
      en: "Captures of the Makeup Inspector",
      it: "Catture del Makeup Inspector",
      pt: "Capturas do Makeup Inspector",
   },
   faces_captures_count: {
      en: "Images of a face with the distance on them: {count}.",
      it: "Immagini di un volto con la distanza sopra: {count}.",
      pt: "Imagens de um rosto com a distância sobre elas: {count}.",
   },
   faces_captures_delete: {
      en: "Delete the captures",
      it: "Cancella le catture",
      pt: "Excluir as capturas",
   },
   faces_delete_all: {
      en: "Delete all data",
      it: "Cancella tutti i dati",
      pt: "Excluir todos os dados",
   },
   faces_confirm: {
      en: "Select again to delete",
      it: "Seleziona di nuovo per cancellare",
      pt: "Selecione de novo para excluir",
   },
   faces_used: {
      en: "The reading compares you with saved face #{id}.",
      it: "La lettura ti confronta con il volto salvato #{id}.",
      pt: "A leitura compara você com o rosto salvo #{id}.",
   },
   faces_question: {
      en: "Are you face #{id}? The model does not match you with it.",
      it: "Sei il volto #{id}? Il modello non ti associa a quel volto.",
      pt: "Você é o rosto #{id}? O modelo não associa você a ele.",
   },
   faces_question_me: {
      en: "It is me",
      it: "Sono io",
      pt: "Sou eu",
   },
   faces_question_state: {
      en: "Different person?",
      it: "Un'altra persona?",
      pt: "Outra pessoa?",
   },
   faces_question_step: {
      en: "A different tool now uses face #{other}. This makeup step compares with face #{id}.",
      it: "Un altro strumento ora usa il volto #{other}. Questo passo di trucco confronta con il volto #{id}.",
      pt: "Outra ferramenta agora usa o rosto #{other}. Esta etapa de maquiagem compara com o rosto #{id}.",
   },
   faces_question_continue: {
      en: "Continue the step",
      it: "Continua il passo",
      pt: "Continuar a etapa",
   },
   faces_question_use: {
      en: "Use face #{id}",
      it: "Usa il volto #{id}",
      pt: "Usar o rosto #{id}",
   },
   faces_new_cancel: {
      en: "Continue with face #{id}",
      it: "Continua con il volto #{id}",
      pt: "Continuar com o rosto #{id}",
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
   placeholder_loading_webcam: {
      context: 'lab.html:31',
      it: 'Caricamento modelli e richiesta della webcam…',
      en: 'Loading models and requesting the webcam…',
      pt: 'Carregando modelos e solicitando a webcam…',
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
   language_label: {
      context: 'lab.html:118',
      it: 'Lingua',
      en: 'Language',
      pt: 'Idioma',
   },
   close_button: {
      context: 'lab.html:93; lab.html:102; lab.html:169; lab.html:180; lab.html:191; lab.html:238; lab.html:255',
      it: 'Chiudi',
      en: 'Close',
      pt: 'Fechar',
   },
   lab_clip_description: {
      en: 'Clip description (optional)',
      it: 'Descrizione della clip (facoltativa)',
      pt: 'Descrição do clipe (opcional)',
   },
   lab_upload_privacy: {
      en: 'Privacy policy ↗',
      it: 'Informativa sulla privacy ↗',
      pt: 'Política de privacidade ↗',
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
   upload_clip_list_label: {
      context: 'lab.html:183',
      it: 'Clip registrate',
      en: 'Recorded clips',
      pt: 'Clipes gravados',
   },
   upload_note_label: {
      context: 'lab.html:132; ghostyle-player.html:183',
      it: 'Descrivi il video (facoltativo). Se il video viene approvato, la descrizione apparirà nel post pubblico.',
      en: 'Describe your clip (optional). If approved, your description will appear in the public post.',
      pt: 'Descreva o vídeo (opcional). Se o vídeo for aprovado, a descrição aparecerá no post público.',
   },
   upload_note_placeholder: {
      context: 'lab.html:187',
      it: 'Cosa mostra questa clip?',
      en: 'What is this clip showing?',
      pt: 'O que este clipe mostra?',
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
   video_upload_network_error_log: {
      context: 'lab-js/camera.js:250',
      it: 'Errore di rete durante il caricamento del video: {message}',
      en: 'Network error while uploading video: {message}',
      pt: 'Erro de rede ao enviar vídeo: {message}',
   },
   measuring_status: {
      context: 'lab-js/lab-ui.js:302',
      it: 'Misurazione…',
      en: 'Measuring…',
      pt: 'Medindo…',
   },
   no_face_in_frame_status: {
      context: 'lab-js/lab-ui.js:356',
      it: 'Nessun volto nel frame',
      en: 'No face in frame',
      pt: 'Nenhum rosto no quadro',
      notes: 'Glossary: frame.',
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
   loader_page_title: {
      context: 'loader.html:7',
      it: 'Video Analyser — Ghostmaxxing',
      en: 'Video Analyser — Ghostmaxxing',
      pt: 'Video Analyser — Ghostmaxxing',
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
   realtime_distance_match_only: {
      en: "At or below 0.60. The model still matches the face.",
      it: "A 0,60 o meno. Il modello riconosce ancora il volto.",
      pt: "A 0,60 ou menos. O modelo ainda reconhece o rosto.",
   },
   realtime_guide_none: {
      en: "Only a face from the Makeup Inspector has a pose guide.",
      it: "Solo un volto del Makeup Inspector ha una guida di posa.",
      pt: "Só um rosto do Makeup Inspector tem um guia de pose.",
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
      en: "No face found",
      it: "Nessun volto trovato",
      pt: "Nenhum rosto encontrado",
   },
   face_check_standard: {
      en: "Standard detection: face found. Approximate detection: not necessary.",
      it: "Individuazione standard: volto trovato. Individuazione approssimata: non necessaria.",
      pt: "Detecção padrão: rosto encontrado. Detecção aproximada: não necessária.",
   },
   face_check_approximate: {
      en: "Standard detection: no face found. Approximate detection: face found.",
      it: "Individuazione standard: nessun volto trovato. Individuazione approssimata: volto trovato.",
      pt: "Detecção padrão: nenhum rosto encontrado. Detecção aproximada: rosto encontrado.",
   },
   face_check_none: {
      en: "Standard detection: no face found. Approximate detection: no face found. There is no distance.",
      it: "Individuazione standard: nessun volto trovato. Individuazione approssimata: nessun volto trovato. Non c'è una distanza.",
      pt: "Detecção padrão: nenhum rosto encontrado. Detecção aproximada: nenhum rosto encontrado. Não há distância.",
   },
   face_check_standard_none: {
      en: "Standard detection: no face found. Approximate detection: not done.",
      it: "Individuazione standard: nessun volto trovato. Individuazione approssimata: non fatta.",
      pt: "Detecção padrão: nenhum rosto encontrado. Detecção aproximada: não feita.",
   },
   face_check_no_subject: {
      en: "No face in frame.",
      it: "Nessun volto nell'inquadratura.",
      pt: "Nenhum rosto no quadro.",
   },
   face_check_idle: {
      en: "No measurement yet.",
      it: "Nessuna misura per ora.",
      pt: "Nenhuma medição ainda.",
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
      en: "Customize Ghostyle",
      it: "Personalizza Ghostyle",
      pt: "Personalizar Ghostyle",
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
   gx_invite_saved: {
      en: "The Showroom compares you with saved face #{id}. To take a new face, select + at the top.",
      it: "Lo Showroom ti confronta con il volto salvato #{id}. Per prendere un volto nuovo, seleziona + in alto.",
      pt: "O Showroom compara você com o rosto salvo #{id}. Para capturar um novo rosto, selecione + no topo.",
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
   gx_hint_few: {
      en: "Not enough clear pictures. Add light and face the camera.",
      it: "Troppo poche immagini chiare. Aggiungi luce e guarda la webcam.",
      pt: "Poucas imagens nítidas. Adicione luz e olhe para a câmera.",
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
      en: "opens “Customize Ghostyle” to adapt the Ghostyle to your face.",
      it: "apre “Personalizza Ghostyle” per adattare il Ghostyle al tuo viso.",
      pt: "abre “Personalizar Ghostyle” para adaptar o Ghostyle ao seu rosto.",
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
      en: "Customize Ghostyle",
      it: "Personalizza Ghostyle",
      pt: "Personalizar Ghostyle",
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
      en: "There is no ranking without a start reading. Select + at the top to take one.",
      it: "Senza la lettura iniziale non c'è classifica. Seleziona + in alto per farla.",
      pt: "Sem a leitura inicial não há classificação. Selecione + no topo para fazê-la.",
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
      en: "Customize Ghostyle",
      it: "Personalizza Ghostyle",
      pt: "Personalizar Ghostyle",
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
      en: "The search needs start images. Select + at the top to take a new face.",
      it: "La ricerca ha bisogno delle immagini iniziali. Seleziona + in alto per prendere un volto nuovo.",
      pt: "A busca precisa das imagens iniciais. Selecione + no topo para capturar um novo rosto.",
   },
   gx_mine_face_no_images: {
      en: "The search needs start images, and face #{id} has none. Select + at the top to take a new face.",
      it: "La ricerca ha bisogno delle immagini iniziali, e il volto #{id} non ne ha. Seleziona + in alto per prendere un volto nuovo.",
      pt: "A busca precisa das imagens iniciais, e o rosto #{id} não tem nenhuma. Selecione + no topo para capturar um novo rosto.",
   },
   gx_mine_wait: {
      en: "The start images are not ready. Wait a moment.",
      it: "Le immagini iniziali non sono pronte. Aspetta un momento.",
      pt: "As imagens iniciais não estão prontas. Aguarde um momento.",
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
      en: "Another Ghostyle has this id. Select Publish again.",
      it: "Un altro Ghostyle ha questo id. Seleziona di nuovo Pubblica.",
      pt: "Outro Ghostyle tem este id. Selecione Publicar de novo.",
   },
   gx_publish_renamed: {
      en: "Sent for a review. The id was in use: the new id is {name}.",
      it: "Inviato per una revisione. L’id era già in uso: il nuovo id è {name}.",
      pt: "Enviado para revisão. O id já estava em uso: o novo id é {name}.",
   },
   gx_publish_only_new: {
      en: "Publish is for a Ghostyle that you made with “Customize Ghostyle”.",
      it: "Pubblica serve per un Ghostyle che hai creato con “Personalizza Ghostyle”.",
      pt: "Publicar é para um Ghostyle que você fez com “Personalizar Ghostyle”.",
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
   // --- Join the research (join-research.html)
   join_kicker: {
      context: "join-research.html",
      en: "Research on collisions",
      it: "Ricerca sulle collisioni",
      pt: "Pesquisa sobre colisões",
   },
   join_title: {
      context: "join-research.html",
      en: "Join the research on face collisions",
      it: "Partecipa alla ricerca sulle collisioni dei volti",
      pt: "Participe da pesquisa sobre colisões de rostos",
   },
   join_lead: {
      context: "join-research.html",
      en: "A collision occurs when a face-recognition model matches the faces of two different persons.",
      it: "Una collisione avviene quando un modello di riconoscimento facciale associa i volti di due persone diverse.",
      pt: "Uma colisão ocorre quando um modelo de reconhecimento facial associa os rostos de duas pessoas diferentes.",
   },
   join_why: {
      context: "join-research.html",
      en: "A <a href=\"/docs/glossary/#ghostyle\">Ghostyle</a> is a digital makeup pattern you can try on your face. A realistic simulation needs the faces of real persons: the research applies Ghostyles to these faces and counts how many collisions they can produce.",
      it: "Un <a href=\"/docs/glossary/#ghostyle\">Ghostyle</a> è un motivo di trucco digitale che puoi provare sul tuo volto. Per una simulazione realistica servono volti di persone reali: la ricerca applica i Ghostyle a questi volti e conta quante collisioni possono produrre.",
      pt: "Um <a href=\"/docs/glossary/#ghostyle\">Ghostyle</a> é um padrão de maquiagem digital que você pode testar no seu rosto. Uma simulação realista precisa dos rostos de pessoas reais: a pesquisa aplica os Ghostyles a esses rostos e conta quantas colisões eles podem produzir.",
   },
   join_priority: {
      context: "join-research.html",
      en: "The pictures show your face and are personal data. Send pictures of your own face only, and only if you are 18 or older.",
      it: "Le immagini mostrano il tuo volto e sono dati personali. Invia solo immagini del tuo volto, e solo se hai almeno 18 anni.",
      pt: "As imagens mostram o seu rosto e são dados pessoais. Envie só imagens do seu próprio rosto, e só se você tiver 18 anos ou mais.",
   },
   join_steps_title: {
      context: "join-research.html",
      en: "What you do",
      it: "Che cosa fai",
      pt: "O que você faz",
   },
   join_step_1: {
      context: "join-research.html",
      en: "Open the camera. The page takes 9 pictures at most: one frontal picture and eight other head poses.",
      it: "Apri la fotocamera. La pagina scatta al massimo 9 immagini: una frontale e otto con la testa in altre posizioni.",
      pt: "Abra a câmera. A página tira no máximo 9 imagens: uma frontal e oito com a cabeça em outras posições.",
   },
   join_step_2: {
      context: "join-research.html",
      en: "Look at the pictures. Remove the ones that you do not want to send.",
      it: "Guarda le immagini. Togli quelle che non vuoi inviare.",
      pt: "Olhe as imagens. Remova as que você não quer enviar.",
   },
   join_step_3: {
      context: "join-research.html",
      en: "Read the consent text. If you agree, send the pictures. The page sends no picture before this step.",
      it: "Leggi il testo del consenso. Se sei d’accordo, invia le immagini. Prima di questo passaggio la pagina non invia nessuna immagine.",
      pt: "Leia o texto do consentimento. Se você concordar, envie as imagens. Antes desta etapa, a página não envia nenhuma imagem.",
   },
   join_step_4: {
      context: "join-research.html",
      en: "Save the receipt. With it you can withdraw your consent at any time, and the server deletes the pictures.",
      it: "Salva la ricevuta. Con la ricevuta puoi revocare il consenso in qualsiasi momento, e il server cancella le immagini.",
      pt: "Salve o recibo. Com ele você pode retirar o consentimento a qualquer momento, e o servidor exclui as imagens.",
   },
   join_conditions: {
      context: "join-research.html",
      en: "Use a face without makeup. Put the light in front of you. Hold the camera at the height of your eyes.",
      it: "Usa un volto senza trucco. Metti la luce davanti a te. Tieni la fotocamera all’altezza degli occhi.",
      pt: "Use um rosto sem maquiagem. Coloque a luz na sua frente. Segure a câmera na altura dos olhos.",
   },
   join_open: {
      context: "join-research.html",
      en: "Open the camera",
      it: "Apri la fotocamera",
      pt: "Abrir a câmera",
   },
   join_links: {
      context: "join-research.html",
      en: "Read the <a href=\"/research-false-positives.html\">method and the results of the research on collisions</a>. <a href=\"/data-protection.html#face-sets\">Data protection</a> tells what the server receives and how long it keeps the pictures.",
      it: "Leggi il <a href=\"/research-false-positives.html\" hreflang=\"en\">metodo e i risultati della ricerca sulle collisioni</a> (in inglese). <a href=\"/data-protection.html#face-sets\" hreflang=\"en\">Data protection</a> (in inglese) dice che cosa riceve il server e per quanto tempo conserva le immagini.",
      pt: "Leia o <a href=\"/research-false-positives.html\" hreflang=\"en\">método e os resultados da pesquisa sobre colisões</a> (em inglês). <a href=\"/data-protection.html#face-sets\" hreflang=\"en\">Data protection</a> (em inglês) diz o que o servidor recebe e por quanto tempo ele guarda as imagens.",
   },
   join_status_consent: {
      context: "join-research.html",
      en: "Getting the consent text…",
      it: "Lettura del testo del consenso…",
      pt: "Obtendo o texto do consentimento…",
   },
   join_status_camera: {
      context: "join-research.html",
      en: "Opening the camera…",
      it: "Apertura della fotocamera…",
      pt: "Abrindo a câmera…",
   },
   join_status_model: {
      context: "join-research.html",
      en: "Loading the face model…",
      it: "Caricamento del modello del volto…",
      pt: "Carregando o modelo do rosto…",
   },
   join_error_consent: {
      context: "join-research.html",
      en: "The server does not answer, thus you cannot send pictures now. Try again later.",
      it: "Il server non risponde, quindi ora non puoi inviare immagini. Riprova più tardi.",
      pt: "O servidor não responde, portanto você não pode enviar imagens agora. Tente de novo mais tarde.",
   },
   join_error_consent_new: {
      context: "join-research.html",
      en: "The consent text of the server is newer than this page. Load the page again.",
      it: "Il testo del consenso del server è più recente di questa pagina. Ricarica la pagina.",
      pt: "O texto do consentimento do servidor é mais novo que esta página. Recarregue a página.",
   },
   join_error_no_camera_api: {
      context: "join-research.html",
      en: "This browser cannot use the camera on this page.",
      it: "Questo browser non può usare la fotocamera in questa pagina.",
      pt: "Este navegador não pode usar a câmera nesta página.",
   },
   join_error_denied: {
      context: "join-research.html",
      en: "The browser has no permission to use the camera. Permit the camera for this site, then try again.",
      it: "Il browser non ha il permesso di usare la fotocamera. Permetti la fotocamera per questo sito, poi riprova.",
      pt: "O navegador não tem permissão para usar a câmera. Permita a câmera para este site e tente de novo.",
   },
   join_error_no_camera: {
      context: "join-research.html",
      en: "No camera found.",
      it: "Nessuna fotocamera trovata.",
      pt: "Nenhuma câmera encontrada.",
   },
   join_error_camera: {
      context: "join-research.html",
      en: "The camera did not start: {message}",
      it: "La fotocamera non si è avviata: {message}",
      pt: "A câmera não iniciou: {message}",
   },
   join_error_model: {
      context: "join-research.html",
      en: "The face model did not load. Check the connection, then try again.",
      it: "Il modello del volto non si è caricato. Controlla la connessione, poi riprova.",
      pt: "O modelo do rosto não carregou. Verifique a conexão e tente de novo.",
   },
   join_camera_title: {
      context: "join-research.html",
      en: "Take the pictures",
      it: "Scatta le immagini",
      pt: "Tire as imagens",
   },
   join_camera_help: {
      context: "join-research.html",
      en: "Turn your head slowly, then hold still. The page takes each picture automatically. If a pose is not possible for you, continue without it.",
      it: "Gira la testa lentamente, poi resta immobile. La pagina scatta ogni immagine da sola. Se una posizione non ti è possibile, continua senza.",
      pt: "Vire a cabeça devagar, depois não se mexa. A página tira cada imagem automaticamente. Se uma posição não for possível para você, continue sem ela.",
   },
   join_look_front: {
      context: "join-research.html",
      en: "Look at the camera",
      it: "Guarda la fotocamera",
      pt: "Olhe para a câmera",
   },
   join_look_right: {
      context: "join-research.html",
      en: "Turn your head to your left",
      it: "Gira la testa alla tua sinistra",
      pt: "Vire a cabeça para a sua esquerda",
   },
   join_look_left: {
      context: "join-research.html",
      en: "Turn your head to your right",
      it: "Gira la testa alla tua destra",
      pt: "Vire a cabeça para a sua direita",
   },
   join_look_up: {
      context: "join-research.html",
      en: "Lift your chin",
      it: "Alza il mento",
      pt: "Levante o queixo",
   },
   join_look_down: {
      context: "join-research.html",
      en: "Lower your chin",
      it: "Abbassa il mento",
      pt: "Abaixe o queixo",
   },
   join_look_up_right: {
      context: "join-research.html",
      en: "Turn to your left and lift your chin",
      it: "Gira a sinistra e alza il mento",
      pt: "Vire para a esquerda e levante o queixo",
   },
   join_look_up_left: {
      context: "join-research.html",
      en: "Turn to your right and lift your chin",
      it: "Gira a destra e alza il mento",
      pt: "Vire para a direita e levante o queixo",
   },
   join_look_down_right: {
      context: "join-research.html",
      en: "Turn to your left and lower your chin",
      it: "Gira a sinistra e abbassa il mento",
      pt: "Vire para a esquerda e abaixe o queixo",
   },
   join_look_down_left: {
      context: "join-research.html",
      en: "Turn to your right and lower your chin",
      it: "Gira a destra e abbassa il mento",
      pt: "Vire para a direita e abaixe o queixo",
   },
   join_hold: {
      context: "join-research.html",
      en: "Hold still",
      it: "Resta immobile",
      pt: "Não se mexa",
   },
   join_problem_no_face: {
      context: "join-research.html",
      en: "No face found",
      it: "Nessun volto trovato",
      pt: "Nenhum rosto encontrado",
   },
   join_problem_more_faces: {
      context: "join-research.html",
      en: "More than one face found. Only your face can be in the image.",
      it: "Più di un volto trovato. Nell’immagine può esserci solo il tuo volto.",
      pt: "Mais de um rosto encontrado. Só o seu rosto pode estar na imagem.",
   },
   join_problem_outside: {
      context: "join-research.html",
      en: "Put your full face in the image",
      it: "Metti tutto il volto nell’immagine",
      pt: "Coloque o rosto inteiro na imagem",
   },
   join_problem_far: {
      context: "join-research.html",
      en: "Move nearer to the camera",
      it: "Avvicinati alla fotocamera",
      pt: "Aproxime-se da câmera",
   },
   join_count: {
      context: "join-research.html",
      en: "{count} of {total} pictures",
      it: "{count} immagini su {total}",
      pt: "{count} de {total} imagens",
   },
   join_pose_taken: {
      context: "join-research.html",
      en: "taken",
      it: "scattata",
      pt: "tirada",
   },
   join_pose_missing: {
      context: "join-research.html",
      en: "missing",
      it: "manca",
      pt: "falta",
   },
   join_continue: {
      context: "join-research.html",
      en: "Continue with these pictures",
      it: "Continua con queste immagini",
      pt: "Continuar com estas imagens",
   },
   join_close: {
      context: "join-research.html",
      en: "Close the camera and delete the pictures",
      it: "Chiudi la fotocamera e cancella le immagini",
      pt: "Fechar a câmera e excluir as imagens",
   },
   join_review_title: {
      context: "join-research.html",
      en: "Look at the pictures",
      it: "Guarda le immagini",
      pt: "Olhe as imagens",
   },
   join_review_help: {
      context: "join-research.html",
      en: "These are the pictures for the server. Remove the tick from a picture to keep it out. The frontal picture is necessary.",
      it: "Queste sono le immagini per il server. Togli la spunta da un’immagine per escluderla. L’immagine frontale è necessaria.",
      pt: "Estas são as imagens para o servidor. Desmarque uma imagem para deixá-la de fora. A imagem frontal é necessária.",
   },
   join_pose_front: {
      context: "join-research.html",
      en: "Frontal picture",
      it: "Immagine frontale",
      pt: "Imagem frontal",
   },
   join_pose_right: {
      context: "join-research.html",
      en: "Head to your left",
      it: "Testa alla tua sinistra",
      pt: "Cabeça para a sua esquerda",
   },
   join_pose_left: {
      context: "join-research.html",
      en: "Head to your right",
      it: "Testa alla tua destra",
      pt: "Cabeça para a sua direita",
   },
   join_pose_up: {
      context: "join-research.html",
      en: "Chin up",
      it: "Mento in alto",
      pt: "Queixo para cima",
   },
   join_pose_down: {
      context: "join-research.html",
      en: "Chin down",
      it: "Mento in basso",
      pt: "Queixo para baixo",
   },
   join_pose_up_right: {
      context: "join-research.html",
      en: "To your left, chin up",
      it: "Alla tua sinistra, mento in alto",
      pt: "Para a esquerda, queixo para cima",
   },
   join_pose_up_left: {
      context: "join-research.html",
      en: "To your right, chin up",
      it: "Alla tua destra, mento in alto",
      pt: "Para a direita, queixo para cima",
   },
   join_pose_down_right: {
      context: "join-research.html",
      en: "To your left, chin down",
      it: "Alla tua sinistra, mento in basso",
      pt: "Para a esquerda, queixo para baixo",
   },
   join_pose_down_left: {
      context: "join-research.html",
      en: "To your right, chin down",
      it: "Alla tua destra, mento in basso",
      pt: "Para a direita, queixo para baixo",
   },
   join_picture_alt: {
      context: "join-research.html",
      en: "Your face. {pose}.",
      it: "Il tuo volto. {pose}.",
      pt: "O seu rosto. {pose}.",
   },
   join_consent_title: {
      context: "join-research.html",
      en: "Consent",
      it: "Consenso",
      pt: "Consentimento",
   },
   join_consent_original: {
      context: "join-research.html",
      en: "English text of the server. This page translates it.",
      it: "Testo inglese del server. Questa pagina lo traduce.",
      pt: "Texto em inglês do servidor. Esta página o traduz.",
   },
   join_consent_1: {
      context: "join-research.html",
      en: "I send up to 9 pictures of my face to the Ghostmaxxing research on false positives.",
      it: "Invio fino a 9 immagini del mio volto alla ricerca di Ghostmaxxing sui falsi positivi.",
      pt: "Envio até 9 imagens do meu rosto para a pesquisa do Ghostmaxxing sobre falsos positivos.",
   },
   join_consent_2: {
      context: "join-research.html",
      en: "The research measures the distance between the faces of different persons for a face-recognition model, and what a Ghostyle changes. This is the only use of my pictures.",
      it: "La ricerca misura la distanza tra i volti di persone diverse per un modello di riconoscimento facciale, e che cosa cambia con un Ghostyle. Questo è l’unico uso delle mie immagini.",
      pt: "A pesquisa mede a distância entre os rostos de pessoas diferentes para um modelo de reconhecimento facial, e o que um Ghostyle muda. Este é o único uso das minhas imagens.",
   },
   join_consent_3: {
      context: "join-research.html",
      en: "I am 18 or older and this is my face.",
      it: "Ho almeno 18 anni e questo è il mio volto.",
      pt: "Tenho 18 anos ou mais e este é o meu rosto.",
   },
   join_consent_4: {
      context: "join-research.html",
      en: "The package has the pictures and the head angle of each picture. It has no video and no name.",
      it: "Il pacchetto contiene le immagini e l’angolo della testa di ogni immagine. Non contiene video né nomi.",
      pt: "O pacote tem as imagens e o ângulo da cabeça de cada imagem. Não tem vídeo nem nome.",
   },
   join_consent_5: {
      context: "join-research.html",
      en: "If I select it, the package also has the public ID of the results that I published. Then the research can connect a Ghostyle result with my face.",
      it: "Se lo seleziono, il pacchetto contiene anche l’ID pubblico dei risultati che ho pubblicato. Allora la ricerca può collegare un risultato di un Ghostyle al mio volto.",
      pt: "Se eu selecionar, o pacote também tem o ID público dos resultados que publiquei. Então a pesquisa pode ligar um resultado de um Ghostyle ao meu rosto.",
   },
   join_consent_6: {
      context: "join-research.html",
      en: "The server deletes a picture where it finds no face, before it saves the package.",
      it: "Il server cancella un’immagine in cui non trova un volto, prima di salvare il pacchetto.",
      pt: "O servidor exclui uma imagem em que não encontra um rosto, antes de salvar o pacote.",
   },
   join_consent_7: {
      context: "join-research.html",
      en: "Ghostmaxxing keeps the pictures on its server and does not publish them. The research publishes numbers only.",
      it: "Ghostmaxxing conserva le immagini sul suo server e non le pubblica. La ricerca pubblica solo numeri.",
      pt: "O Ghostmaxxing guarda as imagens no seu servidor e não as publica. A pesquisa publica só números.",
   },
   join_consent_8: {
      context: "join-research.html",
      en: "The developer of the research looks at the pictures to accept or reject them. This does not happen at a fixed time. If the pictures are not accepted in 30 days, the server deletes them.",
      it: "Chi sviluppa la ricerca guarda le immagini per accettarle o rifiutarle. Non succede in un momento prestabilito. Se le immagini non sono accettate entro 30 giorni, il server le cancella.",
      pt: "Quem desenvolve a pesquisa olha as imagens para aceitá-las ou recusá-las. Isso não acontece em um momento fixo. Se as imagens não forem aceitas em 30 dias, o servidor as exclui.",
   },
   join_consent_9: {
      context: "join-research.html",
      en: "I can delete my pictures at any time with the delete token.",
      it: "Posso cancellare le mie immagini in qualsiasi momento con il codice di cancellazione.",
      pt: "Posso excluir as minhas imagens a qualquer momento com o código de exclusão.",
   },
   join_consent_note: {
      context: "join-research.html",
      en: "The delete token is in the receipt. This page sends no public ID of results.",
      it: "Il codice di cancellazione è nella ricevuta. Questa pagina non invia nessun ID pubblico di risultati.",
      pt: "O código de exclusão está no recibo. Esta página não envia nenhum ID público de resultados.",
   },
   join_agree: {
      context: "join-research.html",
      en: "I agree. This is my face, and I am 18 or older.",
      it: "Accetto. Questo è il mio volto e ho almeno 18 anni.",
      pt: "Concordo. Este é o meu rosto e tenho 18 anos ou mais.",
   },
   join_send: {
      context: "join-research.html",
      en: "Send the pictures ({count})",
      it: "Invia le immagini ({count})",
      pt: "Enviar as imagens ({count})",
   },
   join_again: {
      context: "join-research.html",
      en: "Take the pictures again",
      it: "Scatta di nuovo le immagini",
      pt: "Tirar as imagens de novo",
   },
   join_stop: {
      context: "join-research.html",
      en: "Stop and delete the pictures",
      it: "Interrompi e cancella le immagini",
      pt: "Parar e excluir as imagens",
   },
   join_sending: {
      context: "join-research.html",
      en: "Sending the pictures…",
      it: "Invio delle immagini…",
      pt: "Enviando as imagens…",
   },
   join_error_agree: {
      context: "join-research.html",
      en: "Select the consent box before you send.",
      it: "Seleziona la casella del consenso prima di inviare.",
      pt: "Marque a caixa do consentimento antes de enviar.",
   },
   join_error_limit: {
      context: "join-research.html",
      en: "The server accepts a limited number of submissions from one network each day, and this network is at the limit. Your pictures are still on this page. Change to a different network, for example mobile data, then send again.",
      it: "Il server accetta un numero limitato di invii al giorno dalla stessa rete, e questa rete è al limite. Le tue immagini sono ancora in questa pagina. Passa a un’altra rete, per esempio i dati mobili, poi invia di nuovo.",
      pt: "O servidor aceita um número limitado de envios por dia da mesma rede, e esta rede chegou ao limite. As suas imagens ainda estão nesta página. Mude para outra rede, por exemplo os dados móveis, e envie de novo.",
   },
   join_error_check: {
      context: "join-research.html",
      en: "The server cannot check the pictures now. It saved nothing. Try again later.",
      it: "Il server ora non può controllare le immagini. Non ha salvato nulla. Riprova più tardi.",
      pt: "O servidor não pode verificar as imagens agora. Ele não salvou nada. Tente de novo mais tarde.",
   },
   join_error_no_face: {
      context: "join-research.html",
      en: "The server found no face in the frontal picture. It saved nothing. Take the pictures again.",
      it: "Il server non ha trovato un volto nell’immagine frontale. Non ha salvato nulla. Scatta di nuovo le immagini.",
      pt: "O servidor não encontrou um rosto na imagem frontal. Ele não salvou nada. Tire as imagens de novo.",
   },
   join_error_answer: {
      context: "join-research.html",
      en: "The server did not answer. Your pictures are still on this page. Check the connection, then send again.",
      it: "Il server non ha risposto. Le tue immagini sono ancora in questa pagina. Controlla la connessione, poi invia di nuovo.",
      pt: "O servidor não respondeu. As suas imagens ainda estão nesta página. Verifique a conexão e envie de novo.",
   },
   join_error_other: {
      context: "join-research.html",
      en: "The server refused the pictures: {message}",
      it: "Il server ha rifiutato le immagini: {message}",
      pt: "O servidor recusou as imagens: {message}",
   },
   join_done_title: {
      context: "join-research.html",
      en: "The server has your pictures",
      it: "Il server ha le tue immagini",
      pt: "O servidor tem as suas imagens",
   },
   join_done_help: {
      context: "join-research.html",
      en: "Save the receipt now. It is the only way to delete the pictures yourself. Keep it private: a person who has it can delete your pictures.",
      it: "Salva ora la ricevuta. È l’unico modo per cancellare tu le immagini. Tienila privata: chi ha la ricevuta può cancellare le tue immagini.",
      pt: "Salve o recibo agora. Ele é a única forma de você mesmo excluir as imagens. Mantenha-o privado: quem tem o recibo pode excluir as suas imagens.",
   },
   join_done_shared: {
      context: "join-research.html",
      en: "If this is not your device, save the receipt in a place of yours. Then remove it from this browser.",
      it: "Se questo non è il tuo dispositivo, salva la ricevuta in un posto tuo. Poi toglila da questo browser.",
      pt: "Se este não é o seu dispositivo, salve o recibo em um lugar seu. Depois remova-o deste navegador.",
   },
   join_done_storage: {
      context: "join-research.html",
      en: "This browser cannot keep the receipt. Save it before you close the page.",
      it: "Questo browser non può conservare la ricevuta. Salvala prima di chiudere la pagina.",
      pt: "Este navegador não pode guardar o recibo. Salve-o antes de fechar a página.",
   },
   join_next: {
      context: "join-research.html",
      en: "Start again for a different person",
      it: "Ricomincia per un’altra persona",
      pt: "Começar de novo para outra pessoa",
   },
   join_receipts_title: {
      context: "join-research.html",
      en: "Your receipts",
      it: "Le tue ricevute",
      pt: "Os seus recibos",
   },
   join_receipt_name: {
      context: "join-research.html",
      en: "Receipt {code}",
      it: "Ricevuta {code}",
      pt: "Recibo {code}",
   },
   join_receipt_sent: {
      context: "join-research.html",
      en: "Sent on {date}. Pictures sent: {sent}. Pictures saved by the server: {accepted}.",
      it: "Invio del {date}. Immagini inviate: {sent}. Immagini salvate dal server: {accepted}.",
      pt: "Enviado em {date}. Imagens enviadas: {sent}. Imagens salvas pelo servidor: {accepted}.",
   },
   join_receipt_dropped: {
      context: "join-research.html",
      en: "Not saved: {reasons}.",
      it: "Non salvate: {reasons}.",
      pt: "Não salvas: {reasons}.",
   },
   join_drop_no_face: {
      context: "join-research.html",
      en: "no face found",
      it: "nessun volto trovato",
      pt: "nenhum rosto encontrado",
   },
   join_drop_more_faces: {
      context: "join-research.html",
      en: "more than one face found",
      it: "più di un volto trovato",
      pt: "mais de um rosto encontrado",
   },
   join_drop_unreadable: {
      context: "join-research.html",
      en: "the picture could not be read",
      it: "l’immagine non è leggibile",
      pt: "a imagem não pôde ser lida",
   },
   join_state_pending: {
      context: "join-research.html",
      en: "The pictures wait for a review.",
      it: "Le immagini aspettano una revisione.",
      pt: "As imagens esperam uma revisão.",
   },
   join_state_pending_days: {
      context: "join-research.html",
      en: "The pictures wait for a review. If nobody accepts them in {days} days, the server deletes them.",
      it: "Le immagini aspettano una revisione. Se nessuno le accetta entro {days} giorni, il server le cancella.",
      pt: "As imagens esperam uma revisão. Se ninguém as aceitar em {days} dias, o servidor as exclui.",
   },
   join_state_approved: {
      context: "join-research.html",
      en: "The research accepted the pictures.",
      it: "La ricerca ha accettato le immagini.",
      pt: "A pesquisa aceitou as imagens.",
   },
   join_state_rejected: {
      context: "join-research.html",
      en: "The research rejected the pictures. The server deleted them.",
      it: "La ricerca ha rifiutato le immagini. Il server le ha cancellate.",
      pt: "A pesquisa recusou as imagens. O servidor as excluiu.",
   },
   join_state_expired: {
      context: "join-research.html",
      en: "Nobody reviewed the pictures in time. The server deleted them.",
      it: "Nessuno ha esaminato le immagini in tempo. Il server le ha cancellate.",
      pt: "Ninguém revisou as imagens a tempo. O servidor as excluiu.",
   },
   join_state_deleted: {
      context: "join-research.html",
      en: "You withdrew your consent. The server deleted the pictures.",
      it: "Hai revocato il consenso. Il server ha cancellato le immagini.",
      pt: "Você retirou o consentimento. O servidor excluiu as imagens.",
   },
   join_state_unknown: {
      context: "join-research.html",
      en: "Select “Check the state” to ask the server.",
      it: "Seleziona “Controlla lo stato” per chiederlo al server.",
      pt: "Selecione “Verificar o estado” para perguntar ao servidor.",
   },
   join_save_receipt: {
      context: "join-research.html",
      en: "Save the receipt",
      it: "Salva la ricevuta",
      pt: "Salvar o recibo",
   },
   join_copy_link: {
      context: "join-research.html",
      en: "Copy the private link",
      it: "Copia il link privato",
      pt: "Copiar o link privado",
   },
   join_check: {
      context: "join-research.html",
      en: "Check the state",
      it: "Controlla lo stato",
      pt: "Verificar o estado",
   },
   join_withdraw: {
      context: "join-research.html",
      en: "Withdraw consent and delete the pictures",
      it: "Revoca il consenso e cancella le immagini",
      pt: "Retirar o consentimento e excluir as imagens",
   },
   join_withdraw_question: {
      context: "join-research.html",
      en: "The server deletes the pictures, and the measurements that the research made from them. You cannot undo this.",
      it: "Il server cancella le immagini e le misure che la ricerca ne ha ricavato. Non puoi annullare questa operazione.",
      pt: "O servidor exclui as imagens e as medições que a pesquisa fez com elas. Você não pode desfazer isso.",
   },
   join_withdraw_yes: {
      context: "join-research.html",
      en: "Delete the pictures",
      it: "Cancella le immagini",
      pt: "Excluir as imagens",
   },
   join_forget: {
      context: "join-research.html",
      en: "Remove the receipt from this browser",
      it: "Togli la ricevuta da questo browser",
      pt: "Remover o recibo deste navegador",
   },
   join_forget_question: {
      context: "join-research.html",
      en: "The pictures stay on the server. If you did not save the receipt, you cannot delete them yourself.",
      it: "Le immagini restano sul server. Se non hai salvato la ricevuta, non puoi cancellarle tu.",
      pt: "As imagens ficam no servidor. Se você não salvou o recibo, não pode excluí-las por conta própria.",
   },
   join_forget_yes: {
      context: "join-research.html",
      en: "Remove the receipt",
      it: "Togli la ricevuta",
      pt: "Remover o recibo",
   },
   join_cancel: {
      context: "join-research.html",
      en: "Cancel",
      it: "Annulla",
      pt: "Cancelar",
   },
   join_copied: {
      context: "join-research.html",
      en: "The private link is copied.",
      it: "Il link privato è copiato.",
      pt: "O link privado foi copiado.",
   },
   join_copy_failed: {
      context: "join-research.html",
      en: "The browser did not copy the link. Save the receipt.",
      it: "Il browser non ha copiato il link. Salva la ricevuta.",
      pt: "O navegador não copiou o link. Salve o recibo.",
   },
   join_checking: {
      context: "join-research.html",
      en: "Asking the server…",
      it: "Richiesta al server…",
      pt: "Perguntando ao servidor…",
   },
   join_deleting: {
      context: "join-research.html",
      en: "Deleting the pictures from the server…",
      it: "Cancellazione delle immagini dal server…",
      pt: "Excluindo as imagens do servidor…",
   },
   join_error_receipt: {
      context: "join-research.html",
      en: "The server does not know this receipt.",
      it: "Il server non conosce questa ricevuta.",
      pt: "O servidor não conhece este recibo.",
   },
   join_error_state: {
      context: "join-research.html",
      en: "The state is not available: {message}",
      it: "Lo stato non è disponibile: {message}",
      pt: "O estado não está disponível: {message}",
   },
   join_error_delete: {
      context: "join-research.html",
      en: "The pictures are still on the server: {message}. Try again.",
      it: "Le immagini sono ancora sul server: {message}. Riprova.",
      pt: "As imagens ainda estão no servidor: {message}. Tente de novo.",
   },
   join_link_wrong: {
      context: "join-research.html",
      en: "This private link is not complete. Copy the full link from the receipt.",
      it: "Questo link privato non è completo. Copia tutto il link dalla ricevuta.",
      pt: "Este link privado não está completo. Copie o link inteiro do recibo.",
   },
   join_file_text: {
      context: "join-research.html",
      en: "Ghostmaxxing: receipt for the pictures of your face\n\nSent: {date}\nIdentifier: {id}\nDelete token: {token}\n\nPrivate link:\n{link}\n\nOpen the private link to see the state of the pictures, or to withdraw your consent and delete them.\nKeep this file private: a person who has it can delete your pictures.\nContact: privacy-ghostmaxxing@vecna.eu\n",
      it: "Ghostmaxxing: ricevuta per le immagini del tuo volto\n\nInvio: {date}\nIdentificativo: {id}\nCodice di cancellazione: {token}\n\nLink privato:\n{link}\n\nApri il link privato per vedere lo stato delle immagini, o per revocare il consenso e cancellarle.\nTieni privato questo file: chi lo ha può cancellare le tue immagini.\nContatto: privacy-ghostmaxxing@vecna.eu\n",
      pt: "Ghostmaxxing: recibo das imagens do seu rosto\n\nEnvio: {date}\nIdentificador: {id}\nCódigo de exclusão: {token}\n\nLink privado:\n{link}\n\nAbra o link privado para ver o estado das imagens, ou para retirar o consentimento e excluí-las.\nMantenha este arquivo privado: quem o tem pode excluir as suas imagens.\nContato: privacy-ghostmaxxing@vecna.eu\n",
   },
   // --- end of join-research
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
