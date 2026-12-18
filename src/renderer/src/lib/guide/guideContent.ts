import type { GuideIndexEntry, GuideSection } from './guideTypes'

/**
 * Italian manual content for club organisers and arbiters.
 *
 * Wording follows the labels that are actually visible in the admin window.
 * The text is intentionally practical: it explains when to use a screen, what
 * to check before confirming and what happens to existing data.
 */
export const GUIDE_SECTIONS: readonly GuideSection[] = [
  {
    id: 'welcome',
    title: 'Benvenuto in ArbiterDesk',
    summary:
      'Cos’è ArbiterDesk, come è organizzata la finestra di lavoro e come consultare questo manuale anche senza connessione.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'ArbiterDesk è un’applicazione desktop per Windows che aiuta il presidente di circolo o l’arbitro a gestire tornei di scacchi individuali e a squadre. Funziona completamente offline: non serve un account né una connessione a Internet e tutti i dati del torneo restano in un unico file sul computer. Il programma gestisce un torneo alla volta.'
      },
      {
        kind: 'bullets',
        items: [
          'Turni: genera gli abbinamenti, controlla la bozza, inserisce i risultati e conclude il turno.',
          'Classifica: mostra la graduatoria aggiornata con gli spareggi configurati.',
          'Iscritti: aggiunge, modifica e ordina i giocatori; nei tornei a squadre la scheda si chiama Giocatori e formazione.',
          'Squadre: crea le squadre e assegna i giocatori (compare solo nei tornei a squadre).',
          'Importa: carica molti iscritti da un file CSV, XLSX o XLS.',
          'Copie di sicurezza: crea, ripristina ed esporta il torneo.',
          'Attività: mostra il registro delle operazioni eseguite, in sola lettura.',
          'Impostazioni: riepiloga formato, punteggi e spareggi del torneo.'
        ]
      },
      {
        kind: 'paragraph',
        text: 'Nella barra superiore trovi il pulsante Manuale utente, che apre questa guida, e Info tecniche. Una volta aperto un torneo, nella parte alta della finestra compaiono anche Proiettore, Stampe e PDF, i comandi di stato Attiva torneo, Concludi torneo e Riapri torneo, e Chiudi. Il nome del torneo e lo stato (Preparazione, In corso o Concluso) sono sempre visibili.'
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Consulta il manuale quando devi preparare un torneo, spiegare un passaggio a un collega o controllare cosa fa un comando prima di confermarlo. Puoi aprire una sezione dall’indice, cercare una parola o un comando, e tornare all’indice completo con Torna all’indice completo.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'ArbiterDesk non è certificato FIDE Dutch C.04.3 e non implementa completamente il regolamento FIDE C.07 2026. Gli abbinamenti e gli spareggi sono calcolati con regole dichiarate e verificabili, ma restano uno strumento di supporto: l’arbitro conserva la responsabilità delle decisioni.'
      },
      {
        kind: 'keys',
        title: 'Aprire e chiudere il manuale',
        keys: ['F1', 'Esc'],
        description:
          'F1 apre il manuale utente; premi di nuovo F1 per chiuderlo. Esc chiude il manuale o qualsiasi altra finestra aperta. Mentre scrivi in un campo di testo, F1 non apre il manuale.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Prima serata al circolo: apri ArbiterDesk, seleziona Nuovo torneo, inserisci gli iscritti e genera il Turno 1. Se un collega ti chiede come inserire un risultato, aprigli la sezione Inserire i risultati da tastiera e tornagli all’indice con Torna all’indice completo.'
      }
    ]
  },
  {
    id: 'first-start',
    title: 'Primo avvio e nuovo torneo',
    summary:
      'Dalla schermata Tornei alla creazione del file: aprire, importare, duplicare e configurare un torneo.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'All’avvio ArbiterDesk mostra la schermata Tornei, con i pulsanti Nuovo torneo, Apri torneo… e Importa torneo… e l’elenco Tornei recenti. Per ogni torneo recente trovi Apri, Duplica e Rimuovi dai recenti; se il file non è più al suo posto compare File mancante e Apri resta disattivato. Se l’elenco è vuoto puoi partire da Crea il primo torneo. In basso ci sono anche Importa da JSON e il collegamento Info tecniche.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Nuovo torneo e compila Nome torneo.',
          'Scegli Modalità (Individuale o Squadre) e Sistema di abbinamento (Svizzero o Girone all’italiana).',
          'Indica il Numero turni per lo Svizzero oppure i Turni totali e, nel girone all’italiana, i Cicli del girone (Singolo o Doppio). Nei tornei a squadre imposta anche Scacchiere per squadra.',
          'Scegli Colore iniziale (Bianco al tavolo 1 o Nero al tavolo 1) e Ordinamento iniziale; se scegli Ordine casuale puoi indicare un Codice del sorteggio per ripetere lo stesso sorteggio.',
          'Imposta Punteggio partita e, nei tornei a squadre, Punteggio incontro. Decidi anche Punti per riposo richiesto e Anno di riferimento categorie, che serve ai filtri Under e Over.',
          'In Spareggi aggiungi le voci con Aggiungi spareggio… e Aggiungi, riordinale con le frecce e togli quelle che non servono. L’ordine dall’alto verso il basso è quello applicato in classifica.',
          'Seleziona Crea torneo e scegli nome e cartella del file .db. Il file viene salvato solo se confermi il dialogo di Windows.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Apri torneo… serve per un file .db già esistente; Importa torneo… per importare un torneo esportato come .db; Importa da JSON e Importa JSON per i file JSON esportati da ArbiterDesk.',
          'Duplica prepara un nuovo torneo con le stesse impostazioni del recente selezionato, aggiungendo «— copia» al nome: controlla e cambia il nome prima di Crea torneo.',
          'Rimuovi dai recenti toglie il torneo solo dall’elenco iniziale: il file .db non viene cancellato. La conferma dice «Rimuovere il torneo dai recenti? Il file non viene eliminato.».',
          'Annulla chiude il modulo senza creare nulla. Se il file scelto non è nella cartella giusta, puoi spostarlo in seguito con Esporta torneo o copiando il file .db a torneo chiuso.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'La prima volta che apri ArbiterDesk e ogni volta che inizi un nuovo evento. Se ripeti lo stesso formato di un torneo recente, usa Duplica e modifica solo nome e riferimenti. Per un file ricevuto da un altro computer usa Apri torneo… o Importa torneo….'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Le impostazioni scelte qui diventano bloccate dopo Attiva torneo: formato, turni, punteggi, colore iniziale, ordinamento e ordine degli spareggi non si potranno più modificare dalla scheda Impostazioni. Controlla tutto con calma prima di creare e attivare il torneo. Ogni file .db contiene un solo torneo: per un nuovo evento crea un nuovo file.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Torneo sociale 2026: Individuale, Svizzero, 7 turni, Punteggio partita 1 – ½ – 0, Anno di riferimento categorie 2026, spareggi nell’ordine Buchholz Cut 1, Buchholz, Sonneborn-Berger, Scontro diretto, Vittorie e Vittorie col Nero. Se hai già gestito lo stesso torneo l’anno scorso, parti da Duplica dalla schermata Tornei e cambia il nome.'
      }
    ]
  },
  {
    id: 'settings',
    title: 'Impostazioni del torneo',
    summary:
      'Leggere formato, punteggi, anno categorie e spareggi; attivare, concludere e riaprire il torneo.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Impostazioni mostra il riepilogo del torneo. Nei campi Modalità e Sistema trovi il tipo di torneo; poi Turni, Colore iniziale, Ordinamento iniziale, Punteggio partita, Punti per riposo richiesto, Anno categorie e, se Ordinamento iniziale è Ordine casuale, il Codice del sorteggio. Nei tornei a squadre compaiono anche Scacchiere per squadra, Ordine formazione (Vincolato o Libero) e Punteggio incontro. In fondo la sezione Spareggi elenca i criteri nell’ordine in cui vengono applicati; accanto a Punti scacchiere compare Non applicato nell’individuale quando il torneo è individuale.'
      },
      {
        kind: 'steps',
        items: [
          'Apri la scheda Impostazioni e controlla tutti i valori prima di iniziare.',
          'In stato Preparazione seleziona Modifica impostazioni, cambia i campi necessari nella finestra Modifica impostazioni e conferma con Salva impostazioni. Ogni modifica viene registrata in Attività.',
          'Controlla l’ordine in Spareggi: il primo criterio si applica per primo, poi il secondo e così via. Le voci si aggiungono, si tolgono e si spostano nel modulo delle impostazioni.',
          'Quando iscritti e squadre sono pronti, seleziona Attiva torneo nella barra del torneo: lo stato passa da Preparazione a In corso e diventa possibile generare i turni e inserire i risultati.',
          'A fine manifestazione seleziona Concludi torneo: lo stato passa a Concluso. Per una correzione usa Riapri torneo, che riporta lo stato a In corso. Chiudi chiude il file dopo la conferma «Chiudere il torneo? I dati restano nel file.».'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Attivare il torneo richiede almeno due giocatori nei tornei individuali o almeno due squadre nei tornei a squadre.',
          'Dopo l’attivazione il pulsante cambia in Impostazioni bloccate e le impostazioni non sono più modificabili: per cambiare formato o spareggi devi creare un nuovo torneo o usare Duplica.',
          'Il pulsante Concludi torneo è distinto da Concludi turno: concludere un turno chiude solo quel turno, mentre Concludi torneo chiude l’intera manifestazione.',
          'Punti scacchiere (GP) non entra nella classifica individuale; viene mostrato come Non applicato nell’individuale. Nei gironi all’italiana il Buchholz è poco indicato: se lo selezioni, il programma lo calcola comunque ma segnala l’avviso.',
          'Nei tornei a squadre Ordine formazione Vincolato segue l’ordine in formazione dei giocatori; Libero lascia decidere all’arbitro la disposizione in campo.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima del primo turno per un controllo finale di formato, punteggi e spareggi; dopo l’attivazione per leggere la configurazione; a fine torneo per concludere o riaprire la manifestazione.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Se dimentichi di impostare l’Anno di riferimento categorie prima di attivare il torneo, i filtri Under e Over non potranno calcolare l’età e il programma lo segnalerà. Lo stesso vale per l’anno di nascita mancante negli iscritti: il filtro esclude chi non ha il dato. Concludere il torneo non è obbligatorio per concludere un turno, ma è il passaggio che segna la manifestazione come conclusa.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Prima di attivare un torneo giovanile controlla in Impostazioni che Anno categorie sia 2026 e che gli spareggi siano nell’ordine desiderato. Dopo l’attivazione il pulsante diventa Impostazioni bloccate: se manca un dato, correggi gli iscritti o crea un nuovo torneo con Duplica.'
      }
    ]
  },
  {
    id: 'players-teams',
    title: 'Iscritti, squadre e importazione',
    summary:
      'Aggiungere giocatori e squadre, gestire TPN, formazione e riserve, e importare elenchi da CSV o Excel.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Iscritti (Giocatori e formazione nei tornei a squadre) contiene l’elenco dei partecipanti. Puoi usare la casella Cerca per nome, federazione o FIDE ID…, aggiungere un iscritto con Nuovo iscritto, aprirne più di uno di seguito con Inserimento rapido, modificare o eliminare una riga con le icone di azione e trascinare le righe per cambiare l’ordine. Il modulo chiede Nome, Cognome, Sesso (Maschile o Femminile), Titolo / categoria, Anno di nascita, Federazione, Elo FIDE, Elo FSI, FIDE ID, TPN e Turni di assenza; nei tornei a squadre anche Squadra e Ordine in formazione. La casella Giocatore attivo distingue chi è disponibile da chi si è ritirato.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Iscritti e seleziona Nuovo iscritto oppure Inserimento rapido.',
          'Compila i dati del giocatore. Lascia vuoto il TPN per ricevere il numero successivo, oppure scrivi il numero che vuoi assegnare.',
          'Indica eventuali Turni di assenza con i numeri dei turni separati da virgola (per esempio 2, 4). Non serve disattivare il giocatore per una singola assenza.',
          'Premi Salva. In Inserimento rapido la finestra resta aperta sul giocatore successivo; premi Invio per salvare e passare subito al successivo, Esc per chiudere senza salvare.',
          'Per correggere un iscritto usa l’icona Modifica giocatore e conferma con Aggiorna. Per riordinare trascina le righe: l’ordine aggiornato viene registrato in Attività.'
        ]
      },
      {
        kind: 'keys',
        title: 'Tastiera nell’inserimento rapido',
        keys: ['Invio', 'Esc'],
        description:
          'Nella finestra Inserimento rapido, Invio salva il giocatore e apre subito il successivo; Esc chiude la finestra senza salvare. Nella finestra del giocatore Esc chiude senza salvare.'
      },
      {
        kind: 'bullets',
        items: [
          'Il TPN è il numero di partecipazione: serve per l’ordinamento iniziale e per gli abbinamenti. TPN e ordine in formazione si bloccano dopo la pubblicazione del Turno 1.',
          'Un giocatore con partite già registrate non può essere eliminato: correggi i suoi dati oppure togli la spunta a Giocatore attivo per ritirarlo.',
          'Turni di assenza mette il giocatore in pausa in quei turni: nei tornei svizzeri riceve un riposo richiesto secondo Punti per riposo richiesto; nei gironi all’italiana l’assenza diventa un forfait per non alterare il calendario.',
          'Il passaggio di un giocatore da una squadra all’altra richiede la conferma «Confermo il cambio di squadra» e viene registrato in Attività.'
        ]
      },
      {
        kind: 'paragraph',
        text: 'Nei tornei a squadre apri la scheda Squadre: puoi usare la casella Cerca squadra o circolo…, creare una squadra con Nuova squadra, modificarla o eliminarla con le icone di azione e trascinare le righe per cambiarne l’ordine. Il modulo chiede Nome squadra, Circolo / società, TPN, Turni di assenza e la casella Squadra ritirata; il pulsante di conferma è Crea squadra oppure Aggiorna. I giocatori si aggiungono dalla scheda Iscritti scegliendo Squadra e Ordine in formazione: chi supera il numero di scacchiere per squadra resta riserva a disposizione.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Squadre, seleziona Nuova squadra, compila i dati e conferma con Crea squadra. Ripeti per almeno due squadre.',
          'Passa a Iscritti (Giocatori e formazione) e assegna a ogni giocatore la Squadra e l’Ordine in formazione; controlla che ogni squadra abbia almeno i titolari necessari per le scacchiere configurate.',
          'Prima o durante un turno apri Formazione dall’incontro, scegli i giocatori su ogni scacchiera e conferma con Salva formazione. Gli assenti o i giocatori in pausa non sono disponibili; una scacchiera vuota diventa un forfait.',
          'Se correggi la formazione di un turno già pubblicato compare anche Confermo la correzione dopo la pubblicazione: la correzione crea una copia di sicurezza, ricalcola i risultati e le scacchiere con giocatori cambiati tornano da giocare.',
          'Se una squadra si ritira, puoi spuntare Squadra ritirata oppure usare Ritira nella finestra Disponibilità e ritiri. Una squadra con formazione o partite registrate non può essere eliminata.'
        ]
      },
      {
        kind: 'paragraph',
        text: 'Per caricare un elenco già pronto apri la scheda Importa. Seleziona Scegli file (oppure Cambia file o Rileggi per rileggere il file), controlla l’Anteprima e l’Associazione colonne, scegli come trattare i Giocatori già presenti e conferma con Importa iscritti. Il riquadro Risultato importazione mostra Importati, Aggiornati, Ignorati, Squadre create ed eventuali righe non importate con il numero di riga. Vengono letti solo il primo foglio del file e i valori salvati nelle celle: formule e macro non vengono eseguite.'
      },
      {
        kind: 'steps',
        items: [
          'Prepara un foglio con una riga di intestazione e una riga per iscritto, in CSV, XLSX o XLS.',
          'Apri Importa, seleziona Scegli file e controlla i badge con il tipo di file, il numero di righe e gli eventuali avvisi.',
          'In Associazione colonne collega almeno Nome e Cognome; nei tornei a squadre collega anche Squadra. Se una colonna non ti serve, lascia Non importare.',
          'In Giocatori già presenti scegli Ignora i duplicati, Aggiorna gli esistenti oppure Crea comunque in base a quello che vuoi ottenere.',
          'Seleziona Importa iscritti e controlla il riepilogo. Se alcune righe non sono valide vengono elencate sotto Risultato importazione; se tutte le righe sono non valide il torneo non cambia e non viene registrata alcuna importazione.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Per inserire i primi iscritti o correggere un singolo dato usa Iscritti e Inserimento rapido. Per un elenco già presente in Excel o esportato da un’iscrizione online usa Importa. Per schierare una squadra prima di ogni incontro usa Formazione.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'TPN e ordine in formazione si bloccano dopo la pubblicazione del Turno 1. Un giocatore con partite registrate non si può eliminare e una squadra con formazione o incontri non si può eliminare: correggi i dati o imposta lo stato di ritiro. Prima di un’importazione massiva viene creata automaticamente una copia di sicurezza; controlla sempre la strategia scelta per i duplicati, perché Ignora i duplicati, Aggiorna gli esistenti e Crea comunque producono risultati diversi. Un trasferimento di squadra richiede conferma.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Mario Rossi, Elo FIDE 1750, FIDE ID 1234567, federazione ITA, TPN 12: inseriscilo con Nuovo iscritto. Se non ha Elo FIDE ma ha Elo FSI, compila Elo FSI. Per un torneo a squadre con 4 scacchiere e 5 giocatori per squadra, assegna Ordine in formazione da 1 a 5: i primi quattro giocano e il quinto resta riserva. Un file CSV con colonne Cognome, Nome, Squadra, Elo FIDE, Elo FSI, Federazione e FIDE ID si importa da Importa associando le colonne e scegliendo Aggiorna gli esistenti se stai correggendo un elenco già caricato.'
      }
    ]
  },
  {
    id: 'rounds',
    title: 'Generare e pubblicare i turni',
    summary:
      'Il ciclo di un turno: bozza, controlli, pubblicazione, risultati e conclusione.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Turni è il centro operativo del torneo. A sinistra trovi l’elenco dei turni con il numero, lo stato (Bozza, Pubblicato o Concluso), l’eventuale etichetta Da verificare, il numero di tavoli e quanti incontri sono da giocare. Sotto ci sono Genera turno N (oppure Rigenera turno N se il turno esiste già), Disponibilità e ritiri e il riquadro Scorciatoie da tastiera. Nel pannello principale il turno mostra il titolo Turno N · stato, i pulsanti Info turno, Modifica abbinamenti, Pubblica abbinamenti, Concludi turno o Riapri turno, il riepilogo Tavoli e Da giocare, l’eventuale riquadro Verifica dei punteggi e l’elenco degli incontri.'
      },
      {
        kind: 'steps',
        items: [
          'Assicurati che lo stato del torneo sia In corso; in Preparazione Genera turno non è disponibile.',
          'Seleziona il turno proposto nella colonna Turni e premi Genera turno N. Il programma crea una bozza modificabile con tavoli, colori, riposi e avvisi.',
          'Controlla la bozza: ogni partecipante deve comparire una sola volta, i riposi devono essere corretti e gli avvisi devono essere letti. Puoi correggere gli abbinamenti con Modifica abbinamenti, Inverti colori / casa-ospite o trascinando i tavoli.',
          'Per gli avvisi importanti puoi selezionare Prendi visione: l’avviso resta visibile con l’etichetta Presa visione e viene registrato in Attività. Gli avvisi non bloccano la pubblicazione, ma vanno valutati dall’arbitro.',
          'Seleziona Pubblica abbinamenti. Il turno passa a Pubblicato e diventa possibile inserire i risultati.',
          'Inserisci i risultati di tutti i tavoli. Quando non restano incontri Da giocare seleziona Concludi turno: il turno passa a Concluso e si può generare il successivo.',
          'Ripeti il ciclo per ogni turno previsto; quando tutti i turni sono conclusi, se vuoi chiudere la manifestazione seleziona Concludi torneo nella barra del torneo.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Di norma il turno precedente deve essere Concluso. Se provi a generare il turno successivo mentre il precedente è ancora Pubblicato, il programma chiede conferma con il messaggio «Il turno N non è ancora concluso. Generare comunque il turno N+1 con risultati incompleti?» e registra l’avviso Il turno precedente non era ancora concluso.',
          'Rigenerare un turno elimina abbinamenti, partite e risultati già presenti: il programma chiede conferma con «Rigenerare il turno N? I risultati inseriti saranno eliminati. Verrà prima creata una copia di sicurezza.», crea prima una copia di sicurezza e riporta il turno a Bozza. Se il turno era già Pubblicato o Concluso, la conferma è obbligatoria e i risultati vengono eliminati.',
          'Se un turno è segnato Da verificare, significa che dopo una correzione a un turno precedente gli abbinamenti potrebbero non essere più coerenti con i risultati aggiornati. Il turno non viene rigenerato da solo: controllalo e, se serve, usa Rigenera turno con conferma.',
          'Disponibilità e ritiri apre la finestra omonima: puoi impostare il Turno di riferimento, mettere un partecipante In pausa o togliere la pausa con Togli pausa, e ritirarlo o riattivarlo con Ritira o Riattiva. Se il turno di riferimento è già stato generato, la finestra avvisa che per applicare la modifica a quel turno bisogna rigenerarlo, con una copia di sicurezza.',
          'Nei tornei svizzeri un giocatore aggiunto in ritardo riceve un riposo richiesto a 0 punti per i turni precedenti; nei gironi all’italiana non è possibile aggiungere un partecipante dopo il Turno 1 perché il calendario è già definito.',
          'Info turno mostra i dati tecnici del turno (per esempio i tavoli, l’origine degli abbinamenti e gli avvisi registrati). Serve per controllo e assistenza, non per modificare il torneo.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'All’inizio di ogni turno per generare e pubblicare gli abbinamenti, durante il turno per inserire i risultati e alla fine per Concludi turno. Torna in Turni anche quando compare Da verificare dopo una correzione.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Generare o rigenerare un turno richiede una copia di sicurezza automatica: se la copia non riesce, l’operazione si interrompe senza modificare il torneo. Rigenerare un turno Pubblicato o Concluso distrugge i risultati già inseriti, quindi non farlo senza una ragione precisa. Un turno Da verificare non viene corretto da solo e i turni futuri non vengono rigenerati automaticamente. Gli avvisi non bloccano la pubblicazione, ma la decisione finale spetta all’arbitro.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Turno 1: seleziona Genera turno 1, controlla che tutti i giocatori compaiano una sola volta e che i colori siano accettabili, poi Pubblica abbinamenti. Inserisci i risultati e, quando l’ultimo tavolo è deciso, seleziona Concludi turno. A quel punto il Turno 2 è pronto per essere generato. Se scopri un errore nel Turno 1 dopo aver già giocato il Turno 2, riapri il Turno 1, correggi e controlla il Turno 2 che comparirà come Da verificare.'
      }
    ]
  },
  {
    id: 'pairings',
    title: 'Controllare e correggere gli abbinamenti',
    summary:
      'Spostare tavoli, invertire colori, modificare la bozza e leggere gli avvisi prima di pubblicare.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'In un turno in Bozza puoi cambiare gli abbinamenti prima della pubblicazione. Trascina una riga su un altro tavolo per scambiare due incontri; seleziona Inverti colori / casa-ospite su un incontro per scambiare Bianco e Nero (o Casa e Ospite nei tornei a squadre, invertendo anche tutte le scacchiere); seleziona Modifica abbinamenti per aprire la finestra Modifica abbinamenti · Turno N e scegliere i partecipanti di ogni tavolo. Ogni modifica manuale viene registrata in Attività e l’incontro manuale resta riconoscibile con l’etichetta Modificato.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona un turno in Bozza; se non esiste, crealo con Genera turno.',
          'Per scambiare due incontri trascina la riga di un tavolo su quella di un altro tavolo.',
          'Per correggere i colori o il lato casa-ospite usa Inverti colori / casa-ospite sull’incontro interessato.',
          'Apri Modifica abbinamenti: per ogni Tavolo N scegli Bianco / Casa e Nero / Ospite; per un tavolo di riposo scegli il Partecipante a riposo. I numeri di tavolo e i tipi di riposo restano invariati.',
          'Se manca una scelta, se scegli lo stesso partecipante su due lati dello stesso tavolo o se lo stesso partecipante compare su due tavoli, l’editor resta aperto e mostra il messaggio da correggere, per esempio «Tavolo 2: il partecipante compare già al tavolo 1.».',
          'Seleziona Salva abbinamenti: gli avvisi vengono ricalcolati e mostrati nel turno. Correggi o prendi visione degli avvisi, poi seleziona Pubblica abbinamenti quando la bozza è pronta.',
          'Nei tornei a squadre apri Formazione dall’incontro per scegliere i giocatori su ogni scacchiera e conferma con Salva formazione; usa Forfait dell’incontro per assegnare il forfait all’intero incontro. Le scelte vengono salvate e registrate.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Incontro già disputato: i due partecipanti si sono già incontrati; è un avviso, non un blocco.',
          'Colori: tre partite consecutive con lo stesso colore, più di due partite di differenza tra Bianco e Nero, o un’eccezione di colore nell’ultimo turno vengono segnalati come avvisi.',
          'Cambio di fascia ripetuto: un partecipante che cambierebbe fascia per la seconda volta consecutiva viene segnalato.',
          'Riposo già assegnato: un partecipante che ha già ricevuto un riposo assegnato viene segnalato; il riposo viene assegnato al partecipante con il punteggio più basso.',
          'Turno precedente non concluso: se hai generato il turno con il precedente ancora aperto, l’avviso resta visibile in Info turno.',
          'Verifica dei punteggi: se i totali salvati non coincidono con i risultati, il turno mostra un riquadro di attenzione; i punti vengono ricalcolati dai risultati e l’anomalia viene segnalata.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando una decisione arbitrale cambia un accoppiamento, un colore, un riposo o una formazione prima della pubblicazione. Usalo anche per leggere gli avvisi e decidere se accettarli o correggere la bozza.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'L’editor Modifica abbinamenti è disponibile solo per i turni in Bozza. Dopo Pubblica abbinamenti non puoi più modificare direttamente gli abbinamenti: per cambiarli occorre Rigenera turno, con conferma e copia di sicurezza, eliminando i risultati. I partecipanti non attivi, ritirati o in pausa per quel turno non sono selezionabili, tranne il caso del riposo richiesto. Gli incontri già giocati e gli squilibri di colore non bloccano il salvataggio, ma vanno valutati dall’arbitro.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Due giocatori dello stesso circolo sono al tavolo 4 e vuoi scambiarli con il tavolo 5: trascina la riga del tavolo 4 su quella del tavolo 5, controlla i colori con Inverti colori / casa-ospite e, se serve un aggiustamento fine, apri Modifica abbinamenti e cambia solo i partecipanti interessati. Salva, controlla che gli avvisi siano accettabili e pubblica. La modifica compare in Attività come Abbinamenti aggiornati e l’incontro è registrato come manuale.'
      }
    ]
  },
  {
    id: 'results',
    title: 'Inserire i risultati da tastiera',
    summary:
      'Registrare risultati individuali e a squadre, forfait e uso completo della tastiera.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'In un turno Pubblicato ogni incontro mostra i pulsanti 1–0, ½–½ e 0–1 e il pulsante Forfait. Nei tornei a squadre il risultato si inserisce scacchiera per scacchiera; per l’intero incontro a squadre si usa il pulsante Forfait dell’incontro nella scheda dell’incontro. Il risultato viene salvato appena lo selezioni e la classifica si aggiorna subito. Gli incontri ancora da decidere mostrano Da giocare; un tavolo di riposo mostra Riposo.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Turni e seleziona un turno Pubblicato.',
          'Seleziona 1–0, ½–½ oppure 0–1 sul tavolo o sulla scacchiera interessata. Nei tornei a squadre ripeti per ogni scacchiera dell’incontro.',
          'Per un forfait individuale seleziona Forfait (oppure premi F): nella finestra Risultato forfait scegli 1F–0F per la vittoria del Bianco, 0F–1F per la vittoria del Nero o 0F–0F per il doppio forfait, usando anche i tasti 1, 2 e 3 oppure facendo clic; Esc chiude la finestra. Nella finestra Forfait · tavolo N scegli chi vince l’incontro.',
          'Per inserire molti risultati di seguito usa la tastiera: 1 per 1–0, 2 oppure = per ½–½, 0 per 0–1, F per aprire il forfait. Le frecce ↑ e ↓ spostano il focus tra gli incontri; dopo un salvataggio riuscito il focus passa al successivo incontro da giocare.',
          'Controlla il riquadro Verifica dei punteggi se compare: i totali vengono ricalcolati dai risultati e un’eventuale differenza viene segnalata.',
          'Quando tutti gli incontri sono decisi e non resta nessun Da giocare, seleziona Concludi turno. Per correggere un risultato già inserito usa lo stesso comando; se il turno è Concluso, prima riaprilo con Riapri turno.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'I risultati dei giochi sono mostrati come 1–0, 0–1, ½–½, 1F–0F, 0F–1F, 0F–0F e Riposo; le partite non ancora inserite mostrano Da giocare.',
          'Le scorciatoie da tastiera sono attive solo in un turno Pubblicato e vengono ignorate mentre scrivi in un campo di testo, quando una finestra è aperta o mentre è in corso un salvataggio. Il riquadro Scorciatoie da tastiera nella colonna Turni riepiloga i tasti principali.',
          'Un forfait non aggiunge cronologia dei colori e non conta come vittoria per Vittorie né per Vittorie col Nero. Un turno di riposo non è una partita.',
          'In un incontro a squadre con una scacchiera ancora Da giocare non vengono assegnati i punti incontro, anche se i punti scacchiera già ottenuti restano visibili e conteggiati.',
          'Se selezioni un risultato su un incontro con una scacchiera vacante, il programma apre la scelta del forfait invece di registrare un risultato normale; le scelte incompatibili con il lato vacante sono disattivate.'
        ]
      },
      {
        kind: 'keys',
        title: 'Tastiera nei risultati',
        keys: ['1', '2', '=', '0', 'F', '↑', '↓'],
        description:
          '1 = 1–0, 2 oppure = (anche +) = ½–½, 0 = 0–1, F = forfait. Le frecce spostano il focus tra gli incontri; dopo un risultato salvato il focus passa al successivo da giocare. Nella finestra Risultato forfait i tasti 1, 2 e 3 scelgono 1F–0F, 0F–1F e 0F–0F; Esc chiude. Nella finestra Forfait · tavolo N si sceglie con il mouse o con la tastiera.'
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Durante il turno, appena arriva un risultato. La tastiera è pensata per chi trascrive molti risultati di seguito o per una postazione di servizio al tavolo dell’arbitro.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'La correzione di un risultato in un turno che ha già turni successivi crea prima una copia di sicurezza: i turni futuri non vengono rigenerati automaticamente e possono risultare Da verificare. In un incontro a squadre con una scacchiera da giocare non vengono assegnati i punti incontro. Se il turno è Concluso non puoi modificare i risultati finché non lo riapri con Riapri turno. I tasti risultato non funzionano con una finestra aperta o mentre scrivi in un campo.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Tavolo 1: premi 1 per registrare 1–0; il focus passa al tavolo 2. Premi 2 per una patta e poi 0 per la vittoria del Nero. Se al tavolo 4 il Bianco non si presenta, premi F e poi 1 nella finestra Risultato forfait per registrare 1F–0F. Quando non resta nessun Da giocare, seleziona Concludi turno.'
      }
    ]
  },
  {
    id: 'reopen',
    title: 'Riaprire e correggere i risultati',
    summary:
      'Cosa succede quando si riapre un turno o si corregge un risultato già acquisito: copie di sicurezza, ricalcoli e avvisi.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Un turno Concluso è protetto da modifiche accidentali. Se scopri un errore puoi riaprirlo con Riapri turno nella scheda Turni: il programma chiede conferma con «Riaprire il turno? Le classifiche saranno ricalcolate.», crea una copia di sicurezza automatica con motivo Correzione risultati e riporta il turno a Pubblicato. Se il torneo era Concluso, torna automaticamente In corso. Da quel momento puoi selezionare un nuovo risultato o un nuovo forfait; la classifica viene sempre ricostruita dai risultati.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Turni e seleziona il turno Concluso che vuoi correggere.',
          'Seleziona Riapri turno e conferma. Il turno torna Pubblicato e il torneo, se era Concluso, torna In corso.',
          'Seleziona il nuovo risultato sul tavolo o sulla scacchiera, oppure usa Forfait per un forfait. La modifica viene registrata in Attività come Risultato corretto o Risultato di scacchiera corretto.',
          'Controlla la scheda Classifica: i punteggi e gli spareggi vengono ricalcolati automaticamente, anche per i turni successivi.',
          'Quando hai finito, seleziona Concludi turno per chiudere di nuovo il turno. Se il torneo è finito, seleziona anche Concludi torneo nella barra del torneo.',
          'Controlla i turni successivi: se un turno futuro è segnato Da verificare, aprilo e decidi se gli abbinamenti sono ancora validi; se non lo sono, usa Rigenera turno con conferma.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Ogni riapertura di un turno concluso e ogni correzione in un turno che ha già turni successivi crea prima una copia di sicurezza automatica. Se la copia non riesce, la correzione viene annullata e il torneo non cambia.',
          'I turni successivi non vengono rigenerati automaticamente. Il programma li segna come Da verificare quando gli abbinamenti potrebbero non essere più coerenti con i risultati corretti; la rigenerazione resta una scelta esplicita dell’arbitro.',
          'Rigenerare un turno elimina abbinamenti e risultati di quel turno, chiede conferma e crea una copia di sicurezza; il turno torna in Bozza e va pubblicato di nuovo.',
          'Le correzioni non cancellano lo storico: in Attività restano visibili le operazioni con data, entità e dettagli tecnici. Il registro Attività è in sola lettura e non si può modificare né cancellare.',
          'Non esiste un comando per eliminare un turno: si può solo correggerlo tramite riapertura e modifica, oppure rigenerarlo con conferma.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando scopri un risultato sbagliato, un forfait non registrato o un errore dopo aver già selezionato Concludi turno o Concludi torneo. È anche il passaggio da seguire prima di rigenerare un turno futuro segnato Da verificare.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Riaprire un turno o correggere un risultato non è un’operazione neutra: viene creata una copia di sicurezza e la classifica di tutti i turni viene ricalcolata. I turni futuri non vengono aggiornati da soli e possono risultare Da verificare: controllali prima di pubblicare o stampare. Se rigeneri un turno, i risultati già inseriti in quel turno vengono eliminati. Correggi sempre con attenzione e verifica l’esito in Classifica e in Attività.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Nel Turno 1 il tavolo 2 è stato registrato 0–1 ma il risultato corretto è 1–0, e il Turno 2 è già stato giocato: riapri il Turno 1, seleziona 1–0, controlla la classifica aggiornata e nota che il Turno 2 compare come Da verificare. Apri il Turno 2, controlla se gli abbinamenti sono ancora validi e, solo se necessario, usa Rigenera turno con conferma.'
      }
    ]
  },
  {
    id: 'standings',
    title: 'Classifiche e spareggi',
    summary:
      'Punteggi, ordine degli spareggi, pari merito, filtri rapidi e avvisi da controllare.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Classifica ricostruisce la graduatoria dai risultati dei turni non in Bozza. Nell’individuale il punteggio principale è quello delle partite; nei tornei a squadre è quello degli incontri, mentre i punti scacchiera sono mostrati a parte. La colonna V / P / S indica vittorie, pareggi e sconfitte; il simbolo = accanto alla posizione segnala un pari merito. La classifica è sempre ricalcolata dai risultati: non esiste un totale salvato separatamente che possa restare vecchio dopo una correzione.'
      },
      {
        kind: 'bullets',
        items: [
          'Buchholz Cut 1: somma dei punteggi degli avversari, escluso il valore più basso.',
          'Buchholz: somma dei punteggi di tutti gli avversari.',
          'Sonneborn-Berger: valore dei risultati ottenuti contro gli avversari, pesato dal loro punteggio.',
          'Punti scacchiere: punti ottenuti sulle scacchiere; si applica nei tornei a squadre e non entra nella classifica individuale.',
          'Scontro diretto: confronta i risultati degli incontri tra i partecipanti a pari merito; si applica solo se tutte le coppie del gruppo hanno un incontro concluso sulla scacchiera. Riposi, forfait e incontri in sospeso non contano come incontro diretto.',
          'Vittorie: numero di partite o incontri vinti sulla scacchiera; forfait e riposi non incrementano questo valore. Nei tornei a squadre una vittoria per forfait senza vittorie di scacchiera non conta.',
          'Vittorie col Nero: vittorie ottenute con il Nero; anche qui forfait e riposi non contano.'
        ]
      },
      {
        kind: 'paragraph',
        text: 'Gli spareggi si applicano nell’ordine configurato in Spareggi: se un criterio non è applicabile viene saltato, non convertito in zero. Se tutti i criteri configurati sono esauriti senza separare i partecipanti, restano ex aequo; il TPN serve solo per l’ordine di visualizzazione. Sopra la tabella trovi il Filtro rapido: Tutti, Femminile, Under (età minore o uguale al limite scelto), Over (età maggiore o uguale al limite scelto) e Fascia Elo, con le fasce predefinite e i campi Elo minimo ed Elo massimo. Nei tornei a squadre sono disponibili solo Tutti e Fascia Elo, calcolata sull’Elo medio della squadra. I filtri mostrano un sottoinsieme ma non cambiano le posizioni ufficiali: accanto alla posizione assoluta compare la posizione nel gruppo filtrato.'
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Dopo ogni turno per controllare l’andamento, prima di stampare la classifica o assegnare i premi e alla fine del torneo per verificare l’ordine definitivo. I filtri sono utili per premi di categoria o per elenchi femminili senza alterare la graduatoria ufficiale.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Under e Over calcolano l’età usando l’Anno di riferimento categorie impostato nel torneo e l’Anno di nascita degli iscritti: se manca l’anno di riferimento o l’anno di nascita, il partecipante viene escluso e il programma segnala il problema. I filtri non modificano le posizioni ufficiali e non cambiano la classifica. I punti scacchiere non si applicano nell’individuale; lo scontro diretto viene saltato se manca un incontro concluso per ogni coppia. Il Buchholz è poco indicato nei gironi all’italiana e viene segnalato. Gli spareggi seguono regole dichiarate e non l’intero regolamento FIDE C.07 2026: l’arbitro conserva la responsabilità delle decisioni.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Due giocatori hanno 5,5 punti. Il primo spareggio è Buchholz Cut 1: prevale chi ha affrontato avversari con il totale più alto, escluso il valore più basso. Se anche quel valore è uguale si passa al Buchholz e poi agli spareggi successivi. Se vuoi premiare la migliore Under 18, imposta il Filtro rapido Under 18: le posizioni ufficiali assolute restano quelle della classifica completa, ma vedi solo le giocatrici e i giocatori della categoria.'
      }
    ]
  },
  {
    id: 'projector',
    title: 'Proiettore per il pubblico',
    summary:
      'Una finestra separata di sola lettura per abbinamenti e classifica, con scelta di schermo, tema e scorrimento automatico.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Il pulsante Proiettore nella barra del torneo apre la finestra dei comandi, intitolata Proiettore, con la descrizione «Finestra di sola lettura per il pubblico. I comandi restano in questa finestra.». Lo stato della finestra è indicato da Proiettore aperto o Proiettore chiuso; i pulsanti sono Apri proiettore e Chiudi proiettore. Nella finestra puoi scegliere Vista proiettata (Abbinamenti o Classifica), Turno (Automatico (ultimo turno) oppure un turno specifico), Schermo (Automatico (secondo schermo, se disponibile) oppure un monitor con la sua risoluzione), Tema (Scuro o Chiaro), le caselle Schermo intero e Scorrimento automatico, la Velocità dello scorrimento e, quando la vista è Classifica, il Filtro classifica.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Proiettore dalla barra del torneo e poi Apri proiettore.',
          'Scegli Vista proiettata: Abbinamenti per seguire i tavoli del turno, Classifica per la graduatoria.',
          'Imposta il Turno oppure lascia Automatico (ultimo turno): in automatico il proiettore segue l’ultimo turno generato.',
          'Scegli lo Schermo tra quelli collegati, il Tema Scuro o Chiaro e, se serve, attiva Schermo intero.',
          'Attiva Scorrimento automatico e regola la Velocità con il cursore. Lo scorrimento si interrompe quando interagisci con la finestra con mouse, tocco o tastiera.',
          'Se proietti la Classifica, imposta il Filtro classifica. Nei tornei a squadre sono disponibili Tutti e Fascia Elo; le posizioni assolute restano quelle ufficiali.',
          'Alla fine seleziona Chiudi proiettore. Puoi riaprire il proiettore in qualsiasi momento: alla riapertura carica uno stato aggiornato del torneo.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'La finestra del proiettore è di sola lettura: non mostra comandi di modifica e non può cambiare il torneo. Tutte le modifiche si fanno dalla finestra principale e compaiono nel proiettore dopo il salvataggio.',
          'Quando inserisci o correggi un risultato nella finestra principale, il proiettore si aggiorna da solo. Se i dati cambiano mantenendo la stessa vista, la posizione di scorrimento viene conservata; cambiando vista, turno, filtro o tema si riparte dall’inizio.',
          'Se il proiettore viene chiuso e riaperto, oppure dopo un ripristino o un cambio di torneo, ricarica un’immagine completa e aggiornata del torneo.',
          'Le scelte di vista, turno, filtro, tema, schermo, finestra e scorrimento vengono ricordate alla riapertura del programma. Lo scorrimento automatico è disattivato quando il sistema chiede di ridurre le animazioni.',
          'Gli elenchi lunghi sono gestiti senza limiti di righe e restano scorrevoli; i colori e i caratteri sono locali e ad alto contrasto. Le icone o i comandi di modifica non compaiono nella finestra proiettata.'
        ]
      },
      {
        kind: 'keys',
        title: 'Tastiera nel proiettore',
        keys: ['F11', 'Esc'],
        description:
          'Nella finestra del proiettore F11 attiva o disattiva lo Schermo intero. Esc esce dallo schermo intero quando è attivo. Per chiudere il proiettore usa Chiudi proiettore dalla finestra principale.'
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando il pubblico deve seguire abbinamenti e classifica senza avvicinarsi al computer dell’arbitro, su un secondo monitor o su un proiettore collegato. È utile anche durante la premiazione per mostrare la classifica filtrata per categoria.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Il proiettore non permette di modificare il torneo e non è un secondo programma separato: riflette i dati della finestra principale dopo il salvataggio. Se la finestra del proiettore è chiusa non riceve aggiornamenti finché non la riapri. I filtri della classifica non cambiano le posizioni ufficiali e nelle classifiche a squadre sono disponibili solo Tutti e Fascia Elo. Lo scorrimento automatico si ferma quando interagisci con la finestra e resta disattivato se il sistema chiede di ridurre le animazioni.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Collega un secondo monitor, apri Proiettore, scegli Apri proiettore, Vista proiettata Abbinamenti, Turno Automatico (ultimo turno), Schermo intero e attiva lo Scorrimento automatico con una velocità bassa. A fine turno passa a Classifica e imposta il Filtro classifica Under 18 per la premiazione di categoria. Mentre inserisci i risultati nella finestra principale, il proiettore si aggiorna da solo dopo ogni salvataggio.'
      }
    ]
  },
  {
    id: 'print',
    title: 'Stampe e PDF',
    summary:
      'Cinque documenti A4 pronti per la stampa: lista iscritti, abbinamenti, segnapunti, classifica e tabellone incrociato.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Seleziona Stampe e PDF dalla barra del torneo per aprire la finestra omonima. Puoi preparare la Lista iscritti, gli Abbinamenti del turno, i Segnapunti, la Classifica e il Tabellone incrociato. Per Abbinamenti del turno e Segnapunti scegli il Turno, oppure lascia Automatico (ultimo turno); per Lista iscritti e Classifica puoi scegliere il Filtro documento. Seleziona Esporta PDF… (durante la generazione il pulsante mostra Generazione PDF…), indica nome e destinazione nel dialogo di Windows e attendi la conferma con la dimensione del file. Se annulli il dialogo non viene salvato nulla.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Stampe e PDF e scegli il documento; ogni voce indica il formato: A4 verticale, A4 da ritagliare per i Segnapunti, A4 orizzontale per il Tabellone incrociato.',
          'Per Abbinamenti del turno o Segnapunti imposta il Turno, oppure lascia Automatico (ultimo turno).',
          'Per Lista iscritti o Classifica imposta il Filtro documento (per esempio Femminile, Under, Over o Fascia Elo) se ti serve un sottoinsieme.',
          'Seleziona Esporta PDF…, scegli dove salvare il file nel dialogo di Windows e conferma.',
          'Al termine compare il messaggio «PDF salvato» con la dimensione del file; apri il PDF con il tuo lettore per stamparlo o condividerlo.'
        ]
      },
      {
        kind: 'bullets',
        items: [
          'Lista iscritti: elenco degli iscritti con TPN, nome, titolo o categoria, federazione, Elo, squadra o circolo e fascia di età; il filtro documento riduce l’elenco.',
          'Abbinamenti del turno: tavoli con Bianco e Nero nei tornei individuali, oppure Casa e Ospite con tutte le scacchiere nei tornei a squadre.',
          'Segnapunti: schede da ritagliare, otto per foglio nei tornei individuali e in numero adatto alle scacchiere nei tornei a squadre, con torneo, turno, tavolo, partecipanti, caselle per il risultato e firme. Sono volutamente vuoti: non riportano risultati già salvati.',
          'Classifica: posizione, punteggio principale, Punti scacchiere, colonna V / P / S e colonne degli spareggi configurati. Con un filtro vengono stampate le posizioni assolute ufficiali.',
          'Tabellone incrociato: incrocio di tutti gli incontri, anche con doppio girone, con colore e turno su ogni casella; nei tornei a squadre mostra anche il risultato dell’incontro e i punti scacchiera. È in A4 orizzontale e si divide su più pagine per colonne e righe.',
          'Ogni pagina ripete intestazione e piè di pagina con il nome del torneo, la data di stampa e il numero di pagina. Il numero di pagine e le interruzioni sono calcolati prima dell’esportazione; se un contenuto non entrasse in un foglio A4, il programma rifiuta l’esportazione invece di tagliarlo.',
          'I PDF usano caratteri locali incorporati e sono pensati per la stampa A4 con margini da 10 mm. ArbiterDesk salva solo il PDF: la stampa su carta si avvia dal lettore PDF.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima del turno per stampare Abbinamenti del turno e Segnapunti; dopo il turno per la Classifica; a fine torneo per Lista iscritti e Tabellone incrociato. I filtri della Lista iscritti e della Classifica servono per premi di categoria o elenchi specifici.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'I Segnapunti sono intenzionalmente vuoti e non riportano i risultati già registrati: servono per la compilazione a mano. Il Tabellone incrociato è solo in A4 orizzontale; gli altri documenti sono in A4 verticale. I filtri cambiano il sottoinsieme stampato ma non le posizioni ufficiali della classifica. Se un foglio non entra nel formato A4, l’esportazione viene bloccata con un errore invece di produrre un PDF tagliato: in tal caso segnala la situazione e riprova dopo aver controllato il documento.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Prima del Turno 2 stampa 30 Segnapunti e gli Abbinamenti del turno del Turno 2. Dopo l’ultimo risultato stampa la Classifica completa e il Tabellone incrociato per il tabellone del circolo. Per la premiazione femminile esporta una Classifica con Filtro documento Femminile: le posizioni stampate restano quelle ufficiali della graduatoria.'
      }
    ]
  },
  {
    id: 'security',
    title: 'Sicurezza, offline e copie di sicurezza',
    summary:
      'Dove restano i dati, come funziona l’offline, copie manuali e automatiche, esportazione, importazione e registro Attività.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'ArbiterDesk funziona al 100% offline: non richiede connessione, non crea account, non invia dati a servizi esterni e non include pubblicità, telemetria, segnalazioni di errori o aggiornamenti automatici. Il programma blocca le connessioni di rete, le finestre esterne, i download e le richieste di permessi; le risorse grafiche e i caratteri sono locali. Ogni torneo è un file .db sul computer, scelto al momento della creazione; accanto al file il programma crea una cartella backups per le copie di sicurezza. Le preferenze dell’interfaccia e del proiettore sono salvate nella cartella dati dell’utente di Windows.'
      },
      {
        kind: 'bullets',
        items: [
          'Copie automatiche: prima di ogni generazione o rigenerazione di un turno, di un’importazione massiva, di una correzione retroattiva, di un ripristino e delle operazioni distruttive viene creata una copia di sicurezza. La copia viene verificata e scritta in modo atomico; se non riesce, l’operazione viene annullata senza modificare il torneo.',
          'Copie manuali e motivi: nella scheda Copie di sicurezza, Crea copia di sicurezza salva subito una copia manuale. L’elenco Copie disponibili mostra motivo, data, dimensione e nome file; i motivi possibili sono Manuale, Importazione iscritti, Generazione turno, Correzione risultati, Ripristino, Eliminazione, Prima di importare un torneo e Copia automatica.',
          'Ripristino: seleziona Ripristina su una copia e conferma «Ripristinare la copia del …? Il torneo attuale verrà salvato prima del ripristino.». Prima viene salvata una copia dello stato corrente, poi il torneo viene sostituito con quella scelta e riaperto.',
          'Eliminazione di una copia: seleziona Elimina e conferma «Eliminare questa copia? Il torneo attuale non cambia.». Viene cancellato solo il file della copia selezionata, non il torneo aperto né le altre copie.',
          'Esportazione e importazione: Esporta torneo salva una copia del file .db; Esporta JSON salva il torneo in un file JSON versionato e leggibile; Importa torneo e Importa JSON caricano un file scelto con il dialogo di Windows. Prima dell’importazione o del ripristino viene verificata la validità del file e creata una copia dello stato corrente; un JSON malformato o contenente dati non validi viene rifiutato senza cambiare il torneo.',
          'Attività: la scheda Attività è un registro in sola lettura di tutte le operazioni (data e ora, Revisione, azione in italiano ed entità interessata, per esempio Giocatore, Squadra, Turno, incontro o scacchiera). Le voci sono ordinate dalla più recente; con Precedente e Successiva navighi le pagine da 50 voci e con Dettagli tecnici apri identificativi e dati tecnici solo quando ti servono. Non puoi modificare né cancellare le voci; anche la sola lettura non cambia il torneo.',
          'Rimozione dai recenti: Rimuovi dai recenti nella schermata Tornei toglie il torneo solo dall’elenco dei recenti; il file .db resta sul disco. La finestra del proiettore e il documento di stampa sono isolati: il proiettore non può modificare il torneo e la finestra di stampa riceve solo il documento da esportare.'
        ]
      },
      {
        kind: 'steps',
        items: [
          'Apri la scheda Copie di sicurezza e seleziona Crea copia di sicurezza prima di un’operazione importante, a fine serata o prima di consegnare il torneo a un altro computer.',
          'Per tornare a una copia precedente seleziona Ripristina sulla copia desiderata e conferma; controlla poi i dati e la classifica.',
          'Per eliminare solo una copia vecchia seleziona Elimina e conferma: il torneo aperto non cambia.',
          'Per spostare il torneo su un altro computer usa Esporta torneo o Esporta JSON e conserva il file in un supporto sicuro; sull’altro computer apri la schermata Tornei e usa Apri torneo…, Importa torneo…, Importa da JSON oppure Importa JSON.',
          'Apri Attività per controllare cosa è stato fatto, chi è stato modificato e quando; usa Precedente e Successiva per le pagine e Dettagli tecnici per i dati di assistenza.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima di un’importazione massiva, di una rigenerazione o di una correzione importante; a fine serata per una copia manuale; quando devi consegnare il torneo a un altro computer o a un collega; quando vuoi controllare cosa è stato modificato e quando.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Ripristinare una copia sostituisce il torneo attuale: lo stato corrente viene salvato prima, ma dopo il ripristino i dati sono quelli della copia scelta. Eliminare una copia non cambia il torneo aperto; Rimuovi dai recenti non cancella il file. Il file .db e il file JSON contengono tutti i dati degli iscritti: conservali in un luogo sicuro e condividili solo con chi deve gestire il torneo. Le copie automatiche occupano spazio su disco: elimina con giudizio le copie vecchie di cui non hai più bisogno. Il registro Attività non si può modificare né cancellare.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'A fine serata crea una copia manuale con Crea copia di sicurezza e salva una copia del file .db su una chiavetta usando Esporta torneo. La settimana successiva, su un altro computer, apri ArbiterDesk e usa Importa torneo… per riprendere esattamente da dove eri rimasto. Se durante un turno rigenerato scopri di aver perso un risultato, apri Copie di sicurezza, trova la copia con motivo Generazione turno e seleziona Ripristina; prima di sostituire il torneo attuale viene salvata una copia dello stato corrente.'
      }
    ]
  },
  {
    id: 'faq',
    title: 'Domande frequenti (FAQ)',
    summary:
      'Risposte rapide ai dubbi più comuni su file, abbinamenti, risultati, classifica, stampa, aggiornamenti e sicurezza.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Qui trovi le risposte brevi alle domande che capitano più spesso durante un torneo. Se una risposta rimanda a un’operazione, il nome del pulsante o della scheda è quello che vedi nella finestra di ArbiterDesk.'
      },
      {
        kind: 'bullets',
        items: [
          'Posso usare ArbiterDesk senza Internet? Sì. Il programma funziona completamente offline, non richiede account e non invia dati a servizi esterni; puoi usarlo anche su un computer senza rete.',
          'Dove sono salvati i dati? Ogni torneo è un file .db scelto alla creazione; accanto c’è la cartella backups con le copie di sicurezza. Preferenze e impostazioni del proiettore restano nella cartella dati dell’utente di Windows.',
          'Come sposto il torneo su un altro computer? Copia il file .db a torneo chiuso, oppure usa Esporta torneo o Esporta JSON e sull’altro computer Importa torneo… o Importa JSON. Puoi anche usare Apri torneo… selezionando il file .db copiato.',
          'Perché non posso più modificare le impostazioni? Dopo Attiva torneo le impostazioni diventano bloccate e il pulsante mostra Impostazioni bloccate. Formato, turni, punteggi e spareggi vanno scelti prima in Preparazione; per un nuovo evento usa Duplica dalla schermata Tornei.',
          'Perché non posso cambiare TPN o ordine in formazione? Si bloccano dopo la pubblicazione del Turno 1. Servono a mantenere coerenti ordinamento iniziale, abbinamenti e colori. Correggi gli altri dati del giocatore, che restano modificabili e registrati in Attività.',
          'Perché non riesco a eliminare un giocatore o una squadra? Un giocatore con partite registrate non può essere eliminato: correggi i dati oppure togli Giocatore attivo. Una squadra con formazione o incontri registrati non può essere eliminata: puoi segnarla come Squadra ritirata o usare Ritira in Disponibilità e ritiri.',
          'Perché un turno è segnato Da verificare? Perché dopo una correzione in un turno precedente gli abbinamenti di quel turno potrebbero non essere più coerenti con i risultati aggiornati. Il turno non viene rigenerato da solo: controllalo e, se serve, usa Rigenera turno con conferma e copia di sicurezza.',
          'Posso correggere un risultato dopo Concludi turno o Concludi torneo? Sì. Apri il turno e usa Riapri turno: il turno torna Pubblicato, il torneo torna In corso e viene creata una copia di sicurezza. Correggi il risultato, controlla la classifica e i turni futuri Da verificare, poi Concludi turno di nuovo.',
          'Perché non vedo la classifica di un turno? I turni in Bozza non entrano in classifica. Seleziona Pubblica abbinamenti sul turno e inserisci i risultati: la classifica si aggiorna dai risultati dei turni pubblicati o conclusi.',
          'Perché una squadra ha punti scacchiera ma non punti incontro? In un incontro a squadre con una scacchiera ancora Da giocare non vengono assegnati i punti incontro, anche se i punti scacchiera già ottenuti restano visibili. Completa tutte le scacchiere dell’incontro.',
          'Perché il filtro Under o Over non mostra nessuno? Under e Over usano l’Anno di riferimento categorie del torneo e l’Anno di nascita degli iscritti. Se manca l’anno di riferimento (da impostare prima di Attiva torneo) o l’anno di nascita, il filtro non può calcolare l’età e segnala il problema. I filtri non cambiano le posizioni ufficiali della classifica.',
          'Perché il proiettore non mostra le ultime modifiche? Il proiettore si aggiorna dopo il salvataggio nella finestra principale. Se la finestra del proiettore è chiusa, riaprila con Apri proiettore; è di sola lettura e non permette modifiche. Se il filtro della classifica è attivo, mostra solo il sottoinsieme filtrato mantenendo le posizioni assolute.',
          'Perché i Segnapunti stampati sono vuoti? I Segnapunti sono volutamente vuoti per scrivere a mano il risultato: non riportano i risultati già salvati. Per i dati già inseriti usa Abbinamenti del turno, Classifica o Tabellone incrociato.',
          'Perché una stampa PDF non viene esportata? Se un contenuto non entra in un foglio A4, l’esportazione viene bloccata invece di tagliare il documento. Controlla il documento scelto, il filtro o il turno e riprova; se il problema resta, segnala il caso con i dettagli mostrati dal messaggio di errore.',
          'Qual è lo stato di conformità di ArbiterDesk rispetto a FIDE Dutch C.04.3 e al regolamento C.07? ArbiterDesk non è certificato FIDE Dutch C.04.3 e non implementa completamente il regolamento FIDE C.07 2026. Gli abbinamenti e gli spareggi seguono regole dichiarate e verificabili; l’arbitro conserva la responsabilità delle decisioni.',
          'Ci sono aggiornamenti automatici o account online? No. Non ci sono account, pubblicità, telemetria, segnalazioni automatiche di errori, aggiornamenti automatici o connessioni a servizi esterni. I dati restano sul computer.',
          'Come tolgo un torneo dall’elenco senza cancellarlo? Nella schermata Tornei seleziona Rimuovi dai recenti sul torneo e conferma: il file .db resta sul disco e puoi riaprirlo con Apri torneo….',
          'Dove controllo cosa è stato modificato? Apri la scheda Attività: mostra data e ora, Revisione, azione ed entità interessata. Con Precedente e Successiva scorri le pagine; Dettagli tecnici apre identificativi e dati grezzi solo su richiesta.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando un comando non è disponibile, un turno è segnato Da verificare, un filtro non mostra chi ti aspetti o vuoi capire cosa succede ai dati prima di confermare un’operazione. Se non trovi la risposta, cerca una parola chiave nella casella Cerca nel manuale.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Le risposte riassumono il comportamento di ArbiterDesk e non sostituiscono il regolamento del torneo, le norme FIDE applicabili o le decisioni dell’arbitro. ArbiterDesk non è certificato FIDE Dutch C.04.3 e non implementa completamente il regolamento FIDE C.07 2026. In caso di dubbio su un risultato o una classifica, controlla i risultati in Turni, la scheda Attività e la copia di sicurezza prima di procedere.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Un genitore chiede perché il figlio non compare nella classifica Under 12: controlla in Impostazioni l’Anno categorie, in Iscritti l’Anno di nascita del giocatore e in Classifica il Filtro rapido Under 12. Se il dato manca, correggilo; se il turno è ancora in Bozza, pubblicalo. Le posizioni ufficiali della classifica completa non cambiano.'
      }
    ]
  }
]

/** Compact, ordered index used by the manual sidebar and local search. */
export const GUIDE_INDEX: readonly GuideIndexEntry[] = GUIDE_SECTIONS.map(
  ({ id, title, summary }) => ({ id, title, summary })
)
