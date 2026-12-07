// Standardvilkår for billeje. Kan rettes under Mere > Kontraktvilkår i appen.
// Bør gennemgås af en advokat (fx via FDM eller en brancheorganisation) før brug.
window.defaultTerms = (s) => [
  `1. Lejeperiode. Bilen skal afleveres på det aftalte tidspunkt og sted. Ved forsinket aflevering betaler lejer 1/30 af månedslejen for hvert påbegyndt døgn ud over den aftalte periode, medmindre andet er aftalt skriftligt med udlejer.`,
  `2. Fører. Bilen må kun føres af lejer og den ekstra fører, der er anført i kontrakten. Føreren skal have gyldigt kørekort til bilen og være mindst ${s.minAge} år. Lejer hæfter for, at kun godkendte førere bruger bilen.`,
  `3. Brug af bilen. Bilen må ikke bruges til motorsport, kørselsundervisning, erhvervsmæssig personbefordring, kørsel under påvirkning af alkohol, euforiserende stoffer eller medicin der påvirker køreevnen, eller på anden måde i strid med færdselsloven. Rygning i bilen og dyr i bilen er ikke tilladt uden skriftlig aftale.`,
  `4. Kørsel i udlandet er kun tilladt efter skriftlig aftale med udlejer.`,
  `5. Brændstof. Bilen afleveres med samme brændstofniveau som ved udlevering. Mangler der brændstof, betaler lejer for det manglende brændstof samt et gebyr på ${s.fuelFee} kr.`,
  `6. Kilometer. Lejen omfatter det antal kilometer, der er anført i kontrakten. Kørsel derudover betales med den anførte pris pr. kilometer.`,
  `7. Forsikring og selvrisiko. Bilen er ansvars- og kaskoforsikret. Ved skade på bilen i lejeperioden betaler lejer selvrisikoen anført i kontrakten pr. skade. Lejer hæfter fuldt for skader og tab, der skyldes forsæt, grov uagtsomhed eller brud på punkt 2-4, samt for skader der ikke dækkes af forsikringen.`,
  `8. Skader og uheld. Skader, uheld, tyveri og fejl på bilen skal straks meldes til udlejer. Ved færdselsuheld udfylder lejer en skadeanmeldelse sammen med modparten. Ved personskade eller hvis modparten nægter at samarbejde, skal politiet tilkaldes.`,
  `9. Bøder og afgifter. Parkeringsafgifter, bøder, bro- og vejafgifter samt andre afgifter, der opstår i lejeperioden, betales af lejer. Udlejer kan opkræve et administrationsgebyr på ${s.adminFee} kr. pr. sag.`,
  `10. Depositum. Depositum tilbagebetales senest ${s.depositDays} dage efter aflevering, fratrukket eventuelle beløb lejer skylder efter denne kontrakt.`,
  `11. Misligholdelse. Overholder lejer ikke kontrakten, kan udlejer ophæve den og kræve bilen afleveret straks. Lejer betaler udlejers omkostninger ved at få bilen tilbage.`,
  `12. Persondata. Udlejer behandler lejers oplysninger for at kunne opfylde kontrakten, opkræve betaling og overholde bogføringsloven. Oplysningerne gemmes så længe loven kræver det og videregives kun, når det er nødvendigt, fx til forsikringsselskab eller myndigheder.`,
  `13. Lovvalg. Kontrakten er underlagt dansk ret.`
].join('\n\n');
