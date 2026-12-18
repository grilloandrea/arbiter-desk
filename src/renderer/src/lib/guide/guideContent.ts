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
    id: 'overview',
    title: 'Prima di iniziare',
    summary: 'Come è organizzato ArbiterDesk e dove si trovano i comandi principali.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'ArbiterDesk gestisce un torneo alla volta e salva tutto in un unico file sul computer. Non serve una connessione: iscritti, abbinamenti, risultati, classifica e copie di sicurezza restano in locale. Il nome del torneo aperto compare in alto; sotto si trovano le schede di lavoro.'
      },
      {
        kind: 'bullets',
        items: [
          'Turni: genera gli abbinamenti, inserisce i risultati e conclude il turno.',
          'Classifica: mostra la graduatoria aggiornata con gli spareggi configurati.',
          'Iscritti: aggiunge, modifica e ordina i giocatori; nei tornei a squadre gestisce anche la formazione.',
          'Squadre: crea le squadre e assegna i giocatori (visibile solo nei tornei a squadre).',
          'Importa: legge un file CSV, XLSX o XLS con molti iscritti.',
          'Copie di sicurezza: crea, ripristina ed esporta il torneo.',
          'Attività: mostra il registro delle operazioni eseguite.',
          'Impostazioni: riepiloga formato, punteggi e spareggi del torneo.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Apri questa guida quando devi preparare un torneo, spiegare un passaggio a un collega o controllare cosa fa un comando prima di confermarlo.'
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
        description: 'F1 apre il manuale utente; premi di nuovo F1 per chiuderlo. Esc chiude la finestra del manuale o qualsiasi altra finestra aperta.'
      }
    ]
  },
  {
    id: 'new-tournament',
    title: 'Creare un nuovo torneo',
    summary: 'Dal modulo iniziale al file del torneo: formato, turni, punteggi e spareggi.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Dalla schermata Tornei scegli Nuovo torneo. Compila nome, modalità (Individuale o Squadre), sistema di abbinamento (Svizzero o Girone all’italiana), numero di turni e punteggio. Prima di salvare controlla l’ordine degli spareggi: sarà quello applicato in classifica.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Nuovo torneo.',
          'Scrivi il nome del torneo e scegli Individuale o Squadre.',
          'Scegli Svizzero o Girone all’italiana e indica i turni previsti.',
          'Imposta il punteggio partita; nei tornei a squadre imposta anche il punteggio incontro.',
          'Aggiungi gli spareggi nell’ordine desiderato con Aggiungi e sposta le voci con le frecce.',
          'Seleziona Crea torneo e scegli dove salvare il file .db.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Usa questa schermata per un nuovo evento. Se vuoi ripetere le impostazioni di un torneo recente, usa Duplica dalla schermata Tornei e cambia solo il nome.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Le impostazioni si bloccano dopo l’attivazione del torneo e non si possono più cambiare dalla scheda Impostazioni. Scegli con calma formato, turni, punteggi e ordine degli spareggi prima di iniziare.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Torneo sociale con 28 giocatori: Individuale, Svizzero, 7 turni, punteggio 1 – ½ – 0, spareggi Buchholz Cut 1, Buchholz, Sonneborn-Berger, Scontro diretto, Vittorie e Vittorie col Nero.'
      }
    ]
  },
  {
    id: 'players',
    title: 'Iscritti e inserimento rapido',
    summary: 'Aggiungere i giocatori, assegnare il TPN e preparare l’elenco di partenza.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Iscritti contiene l’elenco dei partecipanti. Con Nuovo iscritto compili tutti i dati; con Inserimento rapido salvi un giocatore e apri subito il successivo, senza tornare all’elenco. Il TPN è il numero di partecipazione usato per l’ordine iniziale e per gli abbinamenti.'
      },
      {
        kind: 'steps',
        items: [
          'Apri la scheda Iscritti.',
          'Seleziona Inserimento rapido per inserire più persone di seguito, oppure Nuovo iscritto per un inserimento completo.',
          'Compila nome, cognome, sesso, titolo o categoria, anno di nascita, federazione, Elo FIDE, Elo FSI e FIDE ID quando disponibili.',
          'Lascia vuoto il TPN per ricevere il numero successivo, oppure indica un numero preciso.',
          'Indica eventuali Turni di assenza e premi Salva. In Inserimento rapido la finestra resta aperta per il giocatore successivo.'
        ]
      },
      {
        kind: 'keys',
        title: 'Tastiera nell’inserimento rapido',
        keys: ['Invio', 'Esc'],
        description: 'Nella finestra Inserimento rapido, Invio salva il giocatore e apre subito il successivo. Esc chiude la finestra senza salvare.'
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Per pochi iscritti o per correggere un singolo dato. Per elenchi già pronti in Excel o CSV usa la scheda Importa.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'TPN e ordine di formazione si bloccano dopo la pubblicazione del Turno 1. Un giocatore con partite registrate non può essere eliminato: puoi modificarlo o renderlo inattivo. Per un’assenza in un turno preciso usa Turni di assenza, non l’inattività.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Mario Rossi, Elo FIDE 1750, FIDE ID 1234567, federazione ITA, TPN 12. Se non ha Elo FIDE ma ha Elo FSI, inserisci quello: la classifica iniziale userà il valore disponibile secondo l’ordinamento scelto.'
      }
    ]
  },
  {
    id: 'teams',
    title: 'Squadre, riserve e formazione',
    summary: 'Preparare un torneo a squadre e schierare i giocatori nelle scacchiere.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Nei tornei a squadre prima si creano le squadre, poi si aggiungono i giocatori dalla scheda Iscritti assegnando squadra e ordine in formazione. Il numero di scacchiere per squadra si imposta alla creazione del torneo. I giocatori oltre le scacchiere restano riserve disponibili.'
      },
      {
        kind: 'steps',
        items: [
          'Apri la scheda Squadre e seleziona Nuova squadra.',
          'Inserisci nome, circolo o società, TPN ed eventuali turni di assenza; indica se la squadra è ritirata.',
          'Passa a Iscritti e aggiungi i giocatori scegliendo la squadra e l’ordine in formazione.',
          'Controlla la colonna Formazione: deve contenere almeno i giocatori necessari per le scacchiere.',
          'Prima di un turno apri Formazione dall’incontro per scegliere chi gioca su ogni scacchiera.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Sempre nei tornei a squadre, anche quando la formazione viene consegnata a voce e inserita subito prima del turno.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Servono almeno due squadre per attivare il torneo. Una squadra con formazione o partite registrate non può essere eliminata. Se una scacchiera resta vuota, l’incontro registra un forfait: controlla la formazione prima di pubblicare gli abbinamenti.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Torneo a squadre con 4 scacchiere e 5 giocatori per squadra: i primi 4 per ordine di formazione giocano, il quinto resta riserva. Se un titolare è assente, la formazione del turno può schierare la riserva.'
      }
    ]
  },
  {
    id: 'import',
    title: 'Importare iscritti da CSV o Excel',
    summary: 'Caricare un elenco, associare le colonne e gestire i duplicati senza perdere dati.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Importa legge un file CSV, XLSX o XLS scelto dal computer. Dopo la lettura mostra le prime righe, propone l’associazione delle colonne e permette di correggerla. L’importazione vera e propria avviene solo quando premi Importa iscritti.'
      },
      {
        kind: 'steps',
        items: [
          'Prepara un foglio con una riga di intestazione e una riga per iscritto.',
          'Apri Importa e seleziona Scegli file.',
          'Controlla il numero di righe e gli eventuali avvisi.',
          'Associa almeno Nome e Cognome; nei tornei a squadre associa anche Squadra.',
          'Scegli la gestione dei giocatori già presenti: Ignora i duplicati, Aggiorna gli esistenti o Crea comunque.',
          'Seleziona Importa iscritti e leggi il riepilogo con importati, aggiornati, ignorati, squadre create ed eventuali righe non importate.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando l’elenco esiste già in un foglio di calcolo o arriva da un’iscrizione online esportata in CSV. Per pochi nomi è più rapido l’inserimento manuale.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Viene letto solo il primo foglio e solo il valore salvato nelle celle: formule e macro non vengono eseguite. Controlla l’anteprima prima di importare. Se tutte le righe sono non valide, il torneo non cambia; se alcune sono valide, vengono importate e le altre restano elencate con il numero di riga.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'File CSV con colonne Cognome, Nome, Squadra, Elo FIDE, Elo FSI, Federazione, FIDE ID. Associa le colonne, scegli Aggiorna gli esistenti se stai correggendo un elenco già importato, quindi controlla il riepilogo finale.'
      }
    ]
  },
  {
    id: 'settings',
    title: 'Impostazioni, attivazione e riapertura',
    summary: 'Cosa si può cambiare prima del via e come si gestiscono stato e spareggi.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Impostazioni riepiloga formato, sistema, turni, punteggi, colore iniziale, ordinamento e spareggi. In Preparazione puoi usare Modifica impostazioni. Quando l’elenco è pronto seleziona Attiva torneo: da quel momento si generano i turni e si inseriscono i risultati.'
      },
      {
        kind: 'steps',
        items: [
          'Controlla nome, modalità, sistema, numero di turni e punteggi.',
          'Verifica l’ordine degli spareggi: la classifica li applica dall’alto verso il basso.',
          'Controlla l’anno di riferimento delle categorie se userai filtri Under o Over.',
          'Seleziona Attiva torneo quando ci sono almeno due partecipanti o due squadre.',
          'A fine manifestazione usa Concludi torneo. Se serve una correzione, Riapri torneo riporta lo stato a In corso.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima del primo turno, per un controllo finale. Dopo l’attivazione apri Impostazioni soprattutto per leggere la configurazione e gli spareggi.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Dopo l’attivazione le impostazioni sono bloccate. Punti scacchiere non entra nella classifica individuale; nei gironi all’italiana il Buchholz è poco indicato e viene segnalato. Concludere il torneo non è obbligatorio per concludere un turno: sono due passaggi distinti.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Prima di attivare un torneo Under 18, imposta l’anno di riferimento delle categorie. Senza quell’anno il filtro Under non può calcolare l’età e il programma lo segnala.'
      }
    ]
  },
  {
    id: 'rounds',
    title: 'Generare e pubblicare i turni',
    summary: 'Il ciclo di un turno: bozza, controllo, pubblicazione, risultati e conclusione.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Turni è il centro operativo. Genera turno crea una bozza con gli abbinamenti; Pubblica abbinamenti rende il turno visibile e permette di inserire i risultati; Concludi turno chiude il turno quando tutte le partite sono decise. Poi si passa al turno successivo.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Turni e seleziona il turno proposto.',
          'Seleziona Genera turno. Il programma crea una bozza modificabile.',
          'Controlla avvisi, colori, riposi e tavoli.',
          'Se va tutto bene seleziona Pubblica abbinamenti.',
          'Inserisci i risultati. Quando non restano partite da giocare seleziona Concludi turno.',
          'Ripeti per il turno successivo.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'All’inizio di ogni turno e ogni volta che un turno precedente viene corretto. Il turno proposto è il primo non ancora generato.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Il torneo deve essere In corso. Di norma il turno precedente deve essere Concluso: se non lo è, il programma chiede conferma e registra un avviso. Rigenerare un turno elimina gli abbinamenti e i risultati esistenti, crea prima una copia di sicurezza e richiede conferma. Un turno contrassegnato Da verificare segnala che gli abbinamenti potrebbero non essere più allineati ai risultati precedenti: non viene rigenerato da solo.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Turno 1: genera la bozza, controlla che tutti i giocatori siano presenti una sola volta, pubblica e inserisci i risultati. Quando l’ultimo risultato è registrato, Concludi turno sblocca il Turno 2.'
      }
    ]
  },
  {
    id: 'pairings',
    title: 'Controllare e correggere gli abbinamenti',
    summary: 'Spostare i tavoli, invertire i colori e usare l’editor della bozza.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'In una bozza puoi cambiare gli abbinamenti prima della pubblicazione. Trascina una riga sull’altra per scambiare due tavoli, usa l’azione Inverti colori / casa-ospite per scambiare Bianco e Nero, oppure apri Modifica abbinamenti per scegliere i partecipanti di ogni tavolo. Ogni modifica manuale resta registrata e marcata Modificato.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona un turno in Bozza.',
          'Trascina una riga su un altro tavolo per scambiare gli incontri.',
          'Usa Inverti colori / casa-ospite per correggere il colore o il lato casa-ospite.',
          'Apri Modifica abbinamenti per cambiare i partecipanti di tutti i tavoli in una sola finestra.',
          'Seleziona Salva abbinamenti. Se un partecipante compare due volte, l’editor resta aperto e indica il tavolo da correggere.',
          'Controlla gli avvisi e pubblica quando la bozza è corretta.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Per una decisione arbitrale prima della pubblicazione: un riposo richiesto, un colore da correggere, un incontro da spostare o una formazione da sistemare.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'L’editor lavora solo su un turno in Bozza. Un doppio partecipante, un tavolo incompleto o un partecipante in pausa bloccano il salvataggio. Un incontro già giocato o un colore insolito generano avvisi, non blocchi: valuta tu se accettarli. Dopo la pubblicazione l’editor non è disponibile: per cambiare gli abbinamenti occorre rigenerare il turno, con conferma e copia di sicurezza.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Due giocatori dello stesso circolo sono al tavolo 4 e un altro incontro è al tavolo 5. Trascina il tavolo 4 sul 5 per scambiarli, controlla i colori e salva. La modifica compare in Attività e i due incontri restano marcati Modificato.'
      }
    ]
  },
  {
    id: 'results',
    title: 'Inserire e correggere i risultati',
    summary: 'Risultati individuali e a squadre, forfait, tastiera e correzioni retroattive.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Dopo la pubblicazione, ogni tavolo mostra i pulsanti 1–0, ½–½ e 0–1. Nei tornei a squadre il risultato si inserisce scacchiera per scacchiera. Il pulsante Forfait apre la scelta tra vittoria del Bianco, vittoria del Nero e doppio forfait. Il risultato viene salvato subito e la classifica si aggiorna.'
      },
      {
        kind: 'steps',
        items: [
          'Apri un turno Pubblicato.',
          'Seleziona il risultato corretto per ogni tavolo o scacchiera.',
          'Per un forfait seleziona Forfait e scegli il caso giusto.',
          'Usa la tastiera per inserire i risultati in sequenza: il focus passa alla partita successiva.',
          'Quando tutte le partite sono decise seleziona Concludi turno.',
          'Per correggere un risultato già inserito usa lo stesso comando: se il turno è concluso, riaprilo prima.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Durante il turno, appena arriva un risultato. La modalità tastiera è pensata per chi trascrive molti risultati di seguito.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Correggere un risultato in un turno che ha già turni successivi crea prima una copia di sicurezza. I turni futuri non vengono rigenerati automaticamente e possono risultare Da verificare. In un incontro a squadre con una scacchiera ancora da giocare non vengono assegnati i punti incontro, anche se i punti scacchiera già ottenuti restano visibili.'
      },
      {
        kind: 'keys',
        title: 'Tastiera nei risultati',
        keys: ['1', '2', '=', '0', 'F', '↑', '↓'],
        description: '1 = 1–0, 2 oppure = = ½–½, 0 = 0–1, F = forfait. Le frecce spostano il focus; dopo un risultato il focus passa alla partita successiva. Nella finestra forfait 1, 2 e 3 scelgono il tipo di forfait, Esc chiude.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Tavolo 1: premi 1 per registrare 1–0. Il focus passa al tavolo 2; premi 2 per la patta e poi 0 per la vittoria del Nero. Se il tavolo 4 è un forfait, premi F e scegli il caso corretto nella finestra.'
      }
    ]
  },
  {
    id: 'standings',
    title: 'Leggere la classifica e gli spareggi',
    summary: 'Punteggi, ordine degli spareggi, ex aequo e avvisi da controllare.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Classifica ricostruisce la graduatoria dai risultati. Nell’individuale il punteggio principale è quello delle partite; nei tornei a squadre è quello degli incontri, con i punti scacchiere mostrati a parte. La colonna V / P / S indica vittorie, pareggi e sconfitte. Il simbolo = accanto alla posizione indica un pari merito.'
      },
      {
        kind: 'bullets',
        items: [
          'Buchholz Cut 1: somma dei punteggi degli avversari, escluso il valore più basso.',
          'Buchholz: somma dei punteggi di tutti gli avversari.',
          'Sonneborn-Berger: valore dei risultati ottenuti contro gli avversari, pesato dal loro punteggio.',
          'Punti scacchiere: punti ottenuti sulle scacchiere; si usa nei tornei a squadre.',
          'Scontro diretto: confronta i risultati degli incontri tra i partecipanti a pari merito.',
          'Vittorie: numero di partite o incontri vinti.',
          'Vittorie col Nero: vittorie ottenute con il Nero.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Dopo ogni turno per controllare l’andamento e alla fine per verificare l’ordine prima della premiazione. La classifica è sempre ricostruita dai risultati, non da un totale salvato a parte.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'I filtri rapidi (Femminile, Under, Over, Fascia Elo) non cambiano la posizione ufficiale: mostrano un sottoinsieme con la posizione assoluta. Se gli spareggi configurati non bastano a separare due partecipanti, restano ex aequo. Lo scontro diretto si applica solo se tutte le coppie del gruppo hanno un incontro concluso; riposi e forfait non contano come incontro diretto.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Due giocatori hanno 5,5 punti. Il primo spareggio è Buchholz Cut 1: vince chi ha affrontato avversari con il totale più alto. Se anche quel valore è uguale, si passa al Buchholz e poi allo spareggio successivo.'
      }
    ]
  },
  {
    id: 'projector',
    title: 'Mostrare il proiettore al pubblico',
    summary: 'Una seconda finestra di sola lettura per abbinamenti e classifica.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Il pulsante Proiettore apre una finestra separata pensata per il pubblico o per un secondo schermo. La finestra è di sola lettura: non permette di modificare il torneo. I comandi restano nella finestra principale, dove scegli vista, turno, schermo, tema, schermo intero e scorrimento automatico.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Proiettore dalla barra del torneo.',
          'Scegli Apri proiettore.',
          'Imposta Vista proiettata su Abbinamenti o Classifica.',
          'Scegli il turno oppure lascia Automatico (ultimo turno).',
          'Seleziona lo schermo, il tema Scuro o Chiaro e, se serve, Schermo intero.',
          'Attiva Scorrimento automatico e regola la velocità; si interrompe quando interagisci con la finestra.',
          'Seleziona Chiudi proiettore per terminare la proiezione.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Quando il pubblico deve seguire abbinamenti e classifica senza avvicinarsi al computer dell’arbitro. È utile anche su un secondo monitor o su un proiettore collegato.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'La finestra del proiettore non accetta modifiche e non mostra i comandi di gestione. Le modifiche fatte nella finestra principale compaiono dopo il salvataggio. Se applichi un filtro alla classifica, le posizioni assolute restano quelle ufficiali; nelle classifiche a squadre sono disponibili solo Tutti e Fascia Elo.'
      },
      {
        kind: 'keys',
        title: 'Tastiera nel proiettore',
        keys: ['F11', 'Esc'],
        description: 'F11 attiva o disattiva lo schermo intero. Esc esce dallo schermo intero quando è attivo; per chiudere il proiettore usa Chiudi proiettore dalla finestra principale.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Secondo monitor collegato: apri il proiettore, scegli Abbinamenti, lascia il turno automatico e attiva Schermo intero. A fine turno passa a Classifica e imposta il filtro Under 18 per la premiazione di categoria.'
      }
    ]
  },
  {
    id: 'print',
    title: 'Stampare documenti e PDF',
    summary: 'Cinque documenti A4 pronti per la stampa, con filtri e turni selezionabili.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'Stampe e PDF apre la scelta del documento. Puoi preparare la Lista iscritti, gli Abbinamenti del turno, i Segnapunti, la Classifica e il Tabellone incrociato. Per abbinamenti e segnapunti scegli il turno; per iscritti e classifica puoi applicare un filtro rapido. Il PDF viene salvato nel percorso scelto con il dialogo di Windows.'
      },
      {
        kind: 'steps',
        items: [
          'Seleziona Stampe e PDF dalla barra del torneo.',
          'Scegli il documento.',
          'Per Abbinamenti del turno o Segnapunti indica il turno, oppure lascia Automatico (ultimo turno).',
          'Per Lista iscritti o Classifica scegli un filtro se serve.',
          'Seleziona Esporta PDF… e indica nome e cartella.',
          'Attendi la conferma con la dimensione del file salvato.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima del turno per i segnapunti e gli abbinamenti; dopo il turno per la classifica; a fine torneo per la lista definitiva e il tabellone incrociato.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'I segnapunti sono volutamente vuoti: servono a scrivere il risultato a mano e non riportano risultati già salvati. Il tabellone incrociato è in A4 orizzontale; gli altri documenti sono in A4 verticale. I filtri cambiano il sottoinsieme stampato ma non le posizioni ufficiali della classifica.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'Prima del Turno 2 stampa 30 segnapunti e gli abbinamenti del Turno 2. Dopo l’ultimo risultato stampa la classifica completa e il tabellone incrociato per il tabellone del circolo.'
      }
    ]
  },
  {
    id: 'backup',
    title: 'Copie di sicurezza, esportazione e Attività',
    summary: 'Proteggere il file, spostarlo su un altro computer e controllare cosa è stato fatto.',
    blocks: [
      {
        kind: 'paragraph',
        text: 'La scheda Copie di sicurezza elenca le copie manuali e automatiche. Crea copia di sicurezza salva una copia del torneo; Ripristina riporta il torneo alla copia scelta; Elimina rimuove solo quella copia. Da qui puoi anche esportare e importare il torneo come database o come JSON. La scheda Attività mostra il registro delle operazioni.'
      },
      {
        kind: 'steps',
        items: [
          'Apri Copie di sicurezza e seleziona Crea copia di sicurezza prima di un’operazione importante.',
          'Per tornare a una copia precedente seleziona Ripristina e conferma.',
          'Per spostare il torneo su un altro computer usa Esporta torneo o Esporta JSON.',
          'Per rientrare da un file usa Importa torneo o Importa JSON.',
          'Apri Attività per controllare le operazioni, la data e l’entità interessata. I dettagli tecnici sono disponibili aprendo Dettagli tecnici.'
        ]
      },
      {
        kind: 'callout',
        tone: 'when',
        title: 'Quando usarlo',
        text: 'Prima di un’importazione massiva, di una rigenerazione o di una correzione importante; a fine serata; quando devi consegnare il torneo a un altro computer.'
      },
      {
        kind: 'callout',
        tone: 'warning',
        title: 'Attenzione',
        text: 'Ripristinare una copia sostituisce il torneo attuale, ma prima viene salvata una copia dello stato corrente. Eliminare una copia non cambia il torneo aperto. Rimuovere un torneo dai recenti non cancella il file: serve solo a toglierlo dall’elenco iniziale. Conserva il file .db in un luogo sicuro: è il torneo completo.'
      },
      {
        kind: 'example',
        title: 'Esempio',
        text: 'A fine serata crea una copia manuale e esporta il torneo su una chiavetta. Se la settimana successiva il computer non è disponibile, apri ArbiterDesk sull’altro computer e usa Importa torneo dalla schermata iniziale.'
      }
    ]
  }
]

/** Compact, ordered index used by the manual sidebar and local search. */
export const GUIDE_INDEX: readonly GuideIndexEntry[] = GUIDE_SECTIONS.map(
  ({ id, title, summary }) => ({ id, title, summary })
)
