// Standardvilkår for billeje. Kan rettes under Mere > Kontraktvilkår i appen.
// Bygget på færdselsloven § 133 a (vanvidskørsel), aftaleloven og GDPR art. 13.
// Bør gennemgås af en advokat før bred brug.
window.defaultTerms = (s) => [
  `1. Lejeperiode. Bilen skal afleveres på det aftalte tidspunkt og sted. Ved forsinket aflevering betaler lejer 1/30 af månedslejen for hvert påbegyndt døgn ud over den aftalte periode, medmindre andet er aftalt skriftligt med udlejer.`,
  `2. Fører. Bilen må kun føres af lejer og den ekstra fører, der er anført i kontrakten. Føreren skal have gyldigt kørekort til bilen og være mindst ${s.minAge} år. Lejer må ikke udlåne, fremleje eller overlade bilen til andre. Lejer hæfter for, at kun godkendte førere bruger bilen, og hæfter for enhver anden førers handlinger som for sine egne.`,
  `3. Brug af bilen. Bilen må ikke bruges til motorsport, kapkørsel, kørselsundervisning, erhvervsmæssig personbefordring, kørsel under påvirkning af alkohol, euforiserende stoffer eller medicin der påvirker køreevnen, strafbare handlinger eller på anden måde i strid med færdselsloven. Rygning og dyr i bilen er ikke tilladt uden skriftlig aftale.`,
  `4. Vanvidskørsel. Vanvidskørsel er strengt forbudt. Ved vanvidskørsel forstås bl.a. kørsel med 200 km/t eller derover, kørsel med mere end 100 % for høj hastighed over 100 km/t, spirituskørsel med en promille over 2,00, særlig hensynsløs kørsel og uagtsomt manddrab eller legemsbeskadigelse under særligt skærpende omstændigheder, jf. færdselsloven § 133 a og straffeloven. Politiet kan beslaglægge og konfiskere bilen, selv om den tilhører udlejer. Beslaglægges eller konfiskeres bilen som følge af lejers eller en førers kørsel, betaler lejer: (a) bilens fulde markedsværdi på beslaglæggelsestidspunktet, (b) udlejers tabte lejeindtægt i hele perioden, bilen ikke kan udlejes, (c) alle omkostninger til advokat, opbevaring, transport og sagsbehandling, og (d) evt. bøder og afgifter. Udlejer kan ophæve kontrakten straks og politianmelde forholdet. Depositum kan modregnes.`,
  `5. Kørsel i udlandet er kun tilladt efter skriftlig aftale med udlejer.`,
  `6. Brændstof. Bilen afleveres med samme brændstofniveau som ved udlevering. Mangler der brændstof, betaler lejer for det manglende brændstof samt et gebyr på ${s.fuelFee} kr.`,
  `7. Kilometer. Lejen omfatter det antal kilometer, der er anført i kontrakten. Kørsel derudover betales med den anførte pris pr. kilometer.`,
  `8. Forsikring og selvrisiko. Bilen er ansvars- og kaskoforsikret. Ved skade på bilen i lejeperioden betaler lejer selvrisikoen anført i kontrakten pr. skade. Lejer hæfter fuldt og uden begrænsning for alle skader, tab og omkostninger, som forsikringen ikke dækker eller som forsikringsselskabet kræver tilbage, herunder skader forvoldt med forsæt eller grov uagtsomhed, ved spiritus- eller narkokørsel, vanvidskørsel, kørsel af ikke-godkendt fører eller ved brud på punkt 2-5.`,
  `9. Skader, uheld og tyveri. Skader, uheld, tyveri og fejl på bilen skal straks meldes til udlejer. Ved færdselsuheld udfylder lejer en skadeanmeldelse sammen med modparten. Ved personskade, eller hvis modparten nægter at samarbejde, skal politiet tilkaldes. Lejer skal låse bilen og opbevare nøgler forsvarligt. Ved tyveri, hvor nøglerne ikke kan afleveres, hæfter lejer for tabet.`,
  `10. Bøder og afgifter. Parkeringsafgifter, bøder, fartbøder, bro- og vejafgifter samt andre afgifter, der opstår i lejeperioden, betales af lejer. Udlejer må oplyse lejers navn og adresse til myndigheder og parkeringsselskaber. Udlejer kan opkræve et administrationsgebyr på ${s.adminFee} kr. pr. sag.`,
  `11. Depositum. Depositum tilbagebetales senest ${s.depositDays} dage efter aflevering, fratrukket eventuelle beløb lejer skylder efter denne kontrakt.`,
  `12. Udlejers ansvar. Udlejer er ikke ansvarlig for lejers indirekte tab, fx tabt arbejdsfortjeneste, mistede aftaler eller udgifter til anden transport, hvis bilen går i stykker eller ikke kan bruges. Udlejer er ikke ansvarlig for ejendele, der efterlades i bilen. Begrænsningerne gælder ikke ved udlejers forsæt eller grove uagtsomhed, ved personskade, eller hvor ufravigelig lovgivning giver lejer ret til mere.`,
  `13. Misligholdelse. Overholder lejer ikke kontrakten, eller har lejer givet urigtige oplysninger, kan udlejer ophæve den og kræve bilen afleveret straks. Udlejer kan i så fald hente bilen. Lejer betaler udlejers omkostninger ved at få bilen tilbage samt udlejers tab.`,
  `14. Elektronisk kommunikation. Lejer accepterer, at kontrakten og meddelelser om lejeforholdet kan sendes til den oplyste e-mailadresse.`,
  `15. Lovvalg og værneting. Kontrakten er underlagt dansk ret. Tvister afgøres ved de danske domstole.`
].join('\n\n');

// Tro og love-erklæring (anbefalet i bemærkningerne til færdselsloven § 133 a)
window.trueDeclaration = () => [
  `Lejer og en evt. ekstra fører erklærer hermed på tro og love:`,
  `- at have gyldigt kørekort til bilen og ikke at være frakendt førerretten eller have fået et kørselsforbud,`,
  `- ikke inden for de seneste 10 år at være straffet for vanvidskørsel, spiritus- eller narkokørsel, særlig hensynsløs kørsel eller grov overtrædelse af hastighedsgrænserne,`,
  `- ikke at ville bruge bilen til vanvidskørsel eller andre strafbare forhold og ikke at overlade bilen til andre,`,
  `- at alle oplysninger givet til udlejer er sande og fuldstændige.`,
  `Lejer er bekendt med, at urigtige oplysninger kan medføre politianmeldelse for bedrageri (straffeloven § 279) og erstatningskrav, og at udlejer kan ophæve kontrakten straks.`
].join('\n');

// Oplysning om behandling af persondata (GDPR art. 13)
window.privacyText = (s) => {
  const co = s.company || {};
  const contact = [co.name, co.cvr ? `CVR ${co.cvr}` : '', [co.address, co.zipCity].filter(Boolean).join(', '), co.phone, co.email].filter(Boolean).join(', ');
  return [
    `Dataansvarlig: ${contact}.`,
    `Hvilke oplysninger: navn, adresse, telefon, e-mail, fødselsdato, kørekortnummer, evt. foto af kørekort, fotos af bilen, underskrift samt oplysninger om lejeforholdet (km, skader, bøder, betalinger). Vi indsamler ikke CPR-nummer.`,
    `Formål og retsgrundlag: (1) at indgå og opfylde lejekontrakten (art. 6, stk. 1, litra b), (2) at overholde bogføringsloven og anden lovgivning (litra c), (3) at beskytte vores biler og varetage vores retskrav, herunder ved skader, bøder, tyveri og vanvidskørsel (legitim interesse, litra f).`,
    `Modtagere: forsikringsselskab, politi og andre myndigheder, parkeringsselskaber, inkasso, advokat og revisor, når det er nødvendigt. Oplysningerne overføres ikke til lande uden for EU/EØS.`,
    `Opbevaring: Kontrakten og regnskabsbilag gemmes i 5 år efter udgangen af det regnskabsår, de vedrører (bogføringsloven). Foto af kørekort slettes, når lejeforholdet er afsluttet og afregnet. Ved en verserende sag gemmes oplysningerne, til sagen er afsluttet.`,
    `Dine rettigheder: Du har ret til indsigt, berigtigelse, sletning, begrænsning, dataportabilitet og til at gøre indsigelse mod behandling baseret på legitim interesse. Kontakt os på oplysningerne ovenfor. Du kan klage til Datatilsynet, Carl Jacobsens Vej 35, 2500 Valby, www.datatilsynet.dk.`,
    `Oplysningerne er nødvendige for at indgå lejekontrakten. Uden dem kan vi ikke udleje bilen.`
  ].join('\n');
};
