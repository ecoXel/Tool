/* Initialisation au chargement */
  // ── Initialisation au chargement de la page ──
  // On travaille toujours en local d'abord (instantané, aucune permission à redemander) ;
  // le fichier CSV partagé, lui, n'est lu/écrit que sur action explicite ("Charger"/"Enregistrer").
  (function initLocal() {
    demandes = loadLocal();
    showView('suivi');
  })();

  (async function initFileConnection() {
    if (!fileApiSupported) { setupFallbackUI(); return; }
    const dir = await idbLoad('dir');
    if (dir) {
      dirHandle = dir;
      csvFileName = (await idbLoad('csvName')) || DEFAULT_CSV_NAME;
      if ((await dir.queryPermission({ mode: 'readwrite' })) === 'granted') {
        // Accès déjà accordé : on récupère tout de suite les modifications des collègues
        // (fusion sûre, nos changements locaux non publiés l'emportent).
        if (await attachCsvFromDir()) {
          updateFileButtons();
          await loadFromFileHandle();
        }
      } else {
        setFileStatus('Dossier "' + dir.name + '" mémorisé : clique sur "Reconnecter" pour redonner l’accès.');
        document.getElementById('btn-reconnect-file').classList.remove('hidden');
        showToast('Fichier partagé à reconnecter : Paramétrage → Reconnecter.', 'warn');
      }
      return;
    }
    const handle = await idbLoad('csv'); // ancien mode : fichier seul, sans boîte d'arrivée IA
    if (!handle) {
      setFileStatus('Travail local (' + demandes.length + ' demande(s)). Clique "Choisir le dossier partagé…" (celui qui contient le CSV).');
      return;
    }
    fileHandle = handle;
    updateFileButtons();
    const already = (await handle.queryPermission({ mode: 'readwrite' })) === 'granted';
    if (already) {
      setFileStatus('Fichier "' + handle.name + '" connecté. Pour activer l’import IA, clique "Choisir le dossier partagé…" (le dossier qui contient ce fichier).');
    } else {
      setFileStatus('Fichier "' + handle.name + '" mémorisé : clique sur "Reconnecter" pour redonner l’accès.');
      document.getElementById('btn-reconnect-file').classList.remove('hidden');
    }
  })();

  // Garde-fou : si des changements n'ont pas encore été publiés dans le fichier partagé,
  // on prévient avant de fermer l'onglet (ils restent en local, mais l'équipe ne les voit pas encore).
  window.addEventListener('beforeunload', function (e) {
    if (currentDemandeId) { syncCurrentDemandeFromCalculator(); persistLocal(); }
    if (fileHandle && (dirtyDemandeIds.size > 0 || deletedDemandeIds.size > 0)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
