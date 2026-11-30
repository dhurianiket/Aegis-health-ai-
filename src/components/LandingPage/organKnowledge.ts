import type { AtlasLanguage, BodyAtlasMarker } from './bodyAtlasData';

export interface OrganFactSource {
  label: string;
  url: string;
}

export interface OrganFtuUnit {
  /** NIH Human Reference Atlas Functional Tissue Unit (FTU) name */
  name: string;
  /** Plain-English microscopic role connecting cells to blood markers */
  detail: Record<AtlasLanguage, string>;
}

export interface OrganKnowledgeEntry {
  markerId: BodyAtlasMarker['id'];
  primaryMesh: string;
  accentHex: string;
  badgeClasses: string;
  organName: Record<AtlasLanguage, string>;
  whatItDoes: Record<AtlasLanguage, string>;
  ftu: OrganFtuUnit;
  facts: ReadonlyArray<Record<AtlasLanguage, string>>;
  relatedTests: ReadonlyArray<string>;
  whatAffectsIt: Record<AtlasLanguage, ReadonlyArray<string>>;
  source: OrganFactSource;
}

export const ORGAN_KNOWLEDGE: ReadonlyArray<OrganKnowledgeEntry> = [
  {
    markerId: 'hba1c',
    primaryMesh: 'pancreas',
    accentHex: '#F59E0B',
    badgeClasses: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
    organName: {
      en: 'Pancreas & Blood Sugar',
      hi: 'पैंक्रियाज और ब्लड शुगर',
      mr: 'स्वादुपिंड आणि रक्तातील साखर',
    },
    whatItDoes: {
      en: 'Releases insulin after meals to move glucose from your blood into cells for daily energy.',
      hi: 'भोजन के बाद इंसुलिन छोड़कर खून की शुगर को शरीर की कोशिकाओं में ऊर्जा के लिए पहुँचाता है।',
      mr: 'जेवणानंतर इन्सुलिन तयार करून रक्तातील साखर पेशींमध्ये ऊर्जेसाठी पोहोचवते.',
    },
    ftu: {
      name: 'Islets of Langerhans (Beta Cells)',
      detail: {
        en: 'Microscopic cell clusters inside the pancreas that sense blood sugar rising and release insulin within minutes.',
        hi: 'पैंक्रियाज के भीतर सूक्ष्म कोशिका समूह जो शुगर बढ़ते ही कुछ ही मिनटों में इंसुलिन छोड़ते हैं।',
        mr: 'स्वादुपिंडातील सूक्ष्म पेशीसमूह जे रक्तातील साखर वाढताच काही मिनिटांत इन्सुलिन सोडतात.',
      },
    },
    facts: [
      {
        en: 'HbA1c reflects your average blood sugar across roughly 90 days because red blood cells live about three months.',
        hi: 'HbA1c लगभग 90 दिनों की औसत शुगर दिखाता है क्योंकि लाल रक्त कोशिकाओं का जीवन लगभग तीन महीने होता है।',
        mr: 'लाल रक्तपेशी सुमारे तीन महिने जगतात, त्यामुळे HbA1c गेल्या ९० दिवसांची सरासरी साखर दाखवते.',
      },
      {
        en: 'Even a 15-minute walk after dinner helps muscles soak up meal glucose without needing extra insulin.',
        hi: 'रात के खाने के बाद 15 मिनट की हल्की सैर भी मांसपेशियों को शुगर इस्तेमाल करने में मदद करती है।',
        mr: 'रात्रीच्या जेवणानंतर १५ मिनिटे चालल्याने स्नायू अतिरिक्त इन्सुलिनशिवाय साखर वापरतात.',
      },
      {
        en: 'The pancreas does double duty: making digestive enzymes for food and hormones for sugar balance.',
        hi: 'पैंक्रियाज दोहरा काम करता है: भोजन पचाने वाले एंजाइम बनाना और ब्लड शुगर संतुलित रखना।',
        mr: 'स्वादुपिंड दुहेरी काम करते: अन्न पचवणारे एन्झाइम्स तयार करणे आणि साखरेचे संतुलन राखणे.',
      },
    ],
    relatedTests: ['HbA1c', 'Fasting Glucose', 'Post-Meal Sugar', 'Fasting Insulin'],
    whatAffectsIt: {
      en: ['Refined carbs & late dinners', 'Daily walking & strength', 'Sleep quality', 'Family history'],
      hi: ['ज़्यादा मीठा व देर से खाना', 'रोज़ाना टहलना व व्यायाम', 'नींद की गुणवत्ता', 'पारिवारिक इतिहास'],
      mr: ['जास्त साखर व उशिरा जेवण', 'रोजचे चालणे व व्यायाम', 'पुरेशी झोप', 'कौटुंबिक इतिहास'],
    },
    source: {
      label: 'NIH NIDDK — The A1C Test & Diabetes',
      url: 'https://www.niddk.nih.gov/health-information/diagnostic-tests/a1c-test',
    },
  },
  {
    markerId: 'ldl',
    primaryMesh: 'heart',
    accentHex: '#FB7185',
    badgeClasses: 'bg-rose-500/15 text-rose-200 border-rose-400/35',
    organName: {
      en: 'Heart & Arteries',
      hi: 'हृदय और धमनियाँ',
      mr: 'हृदय आणि रक्तवाहिन्या',
    },
    whatItDoes: {
      en: 'Pumps oxygen-rich blood through roughly 96,000 km of vessels to nourish every organ around the clock.',
      hi: 'लगभग 96,000 किमी लंबी रक्त वाहिकाओं के ज़रिए दिन-रात पूरे शरीर में ऑक्सीजन युक्त खून पहुँचाता है।',
      mr: 'सुमारे ९६,००० किमी लांबीच्या रक्तवाहिन्यांतून दिवसरात्र ऑक्सिजनयुक्त रक्त शरीरभर पोहोचवते.',
    },
    ftu: {
      name: 'Coronary Arteries & Myocytes',
      detail: {
        en: 'Micro-muscles powering every heartbeat while arterial linings keep LDL cholesterol from building up.',
        hi: 'सूक्ष्म हृदय मांसपेशियाँ हर धड़कन को ऊर्जा देती हैं, जबकि स्वस्थ धमनी परत LDL को जमने से रोकती है।',
        mr: 'सूक्ष्म हृदयस्नायू प्रत्येक धडधडीला शक्ती देतात, तर निरोगी रक्तवाहिन्या LDL साचण्यापासून वाचवतात.',
      },
    },
    facts: [
      {
        en: 'An average adult heart beats about 100,000 times every single day — over 35 million beats a year.',
        hi: 'एक स्वस्थ वयस्क का दिल हर दिन लगभग 1,00,000 बार धड़कता है — साल में 3.5 करोड़ से ज़्यादा बार।',
        mr: 'निरोगी व्यक्तीचे हृदय दररोज सुमारे १,००,००० वेळा धडकते — वर्षातून साडेतीन कोटींपेक्षा जास्त.',
      },
      {
        en: 'LDL cholesterol often causes zero symptoms for years, which is why routine lipid panels matter early.',
        hi: 'बढ़ा हुआ LDL कोलेस्ट्रॉल वर्षों तक कोई लक्षण नहीं दिखाता, इसलिए नियमित लिपिड जाँच ज़रूरी होती है।',
        mr: 'वाढलेले LDL कोलेस्ट्रॉल वर्षानुवर्षे कोणतीही लक्षणे दाखवत नाही, म्हणून नियमित लिपिड तपासणी महत्त्वाची असते.',
      },
      {
        en: 'Soluble fiber in oats, dals, and apples helps bind excess cholesterol gently inside the gut.',
        hi: 'दाल, ओट्स और फलों में मौजूद घुलनशील फाइबर शरीर से अतिरिक्त कोलेस्ट्रॉल निकालने में मदद करता है।',
        mr: 'डाळी, ओट्स आणि फळांमधील फायबर अतिरिक्त कोलेस्ट्रॉल कमी ठेवण्यास मदत करते.',
      },
    ],
    relatedTests: ['LDL Cholesterol', 'HDL', 'Triglycerides', 'ApoB', 'hs-CRP'],
    whatAffectsIt: {
      en: ['Trans fats & deep-fried oils', 'Brisk cardio activity', 'Blood pressure & smoking', 'Genetics'],
      hi: ['तला-भुना व ट्रांस फैट', 'तेज़ चलना व व्यायाम', 'ब्लड प्रेशर व धूम्रपान', 'आनुवंशिक कारण'],
      mr: ['तळलेले पदार्थ व ट्रान्स फॅट', 'वेगवान चालणे व व्यायाम', 'रक्तदाब व धूम्रपान', 'आनुवंशिकता'],
    },
    source: {
      label: 'NIH NHLBI — Blood Cholesterol',
      url: 'https://www.nhlbi.nih.gov/health/blood-cholesterol',
    },
  },
  {
    markerId: 'alt',
    primaryMesh: 'liver',
    accentHex: '#F97316',
    badgeClasses: 'bg-orange-500/15 text-orange-200 border-orange-400/35',
    organName: {
      en: 'Liver',
      hi: 'लिवर (यकृत)',
      mr: 'यकृत (लिव्हर)',
    },
    whatItDoes: {
      en: 'Acts as your body’s chemical filter: processes nutrients, breaks down medicines, and stores clean energy.',
      hi: 'शरीर की रासायनिक प्रयोगशाला की तरह काम करता है — पोषक तत्वों को पचाता है और दवाइयों को फ़िल्टर करता है।',
      mr: 'शरीरातील रासायनिक केंद्र म्हणून काम करते — अन्नघटक प्रक्रिया करणे, औषधे गाळणे आणि ऊर्जा साठवणे.',
    },
    ftu: {
      name: 'Liver Lobule (Hepatocytes)',
      detail: {
        en: 'Hexagonal microscopic units of liver cells that process food nutrients and release ALT if irritated.',
        hi: 'यकृत कोशिकाओं की षट्कोणीय इकाइयाँ जो पोषक तत्व पचाती हैं और सूजन होने पर ALT रक्त में छोड़ती हैं।',
        mr: 'यकृत पेशींचे षटकोनी सूक्ष्म घटक जे अन्नघटक पचवतात आणि तणाव आल्यास ALT रक्तात सोडतात.',
      },
    },
    facts: [
      {
        en: 'The liver performs over 500 essential jobs and is the only internal human organ able to regenerate tissue.',
        hi: 'लिवर 500 से अधिक ज़रूरी काम करता है और शरीर का अकेला अंदरूनी अंग है जो खुद को दोबारा बना सकता है।',
        mr: 'यकृत ५०० हून अधिक कामे करते आणि स्वतःची पुनर्निर्मिती करू शकणारे एकमेव अंतर्गत अवयव आहे.',
      },
      {
        en: 'Mildly raised ALT (SGPT) is often linked to everyday fatty liver — frequently reversible with early habits.',
        hi: 'थोड़ा बढ़ा हुआ ALT (SGPT) अक्सर फैटी लिवर से जुड़ा होता है, जो शुरुआती आदतों से सुधर सकता है।',
        mr: 'किंचित वाढलेले ALT (SGPT) अनेकदा फॅटी लिव्हरशी जोडलेले असते, जे योग्य सवयींनी सुधारू शकते.',
      },
      {
        en: 'Everything absorbed from your food passes through the liver first before entering general circulation.',
        hi: 'भोजन से अवशोषित हर चीज़ शरीर में फैलने से पहले लिवर से होकर गुज़रती है।',
        mr: 'अन्नातून शोषलेला प्रत्येक घटक संपूर्ण रक्तात जाण्यापूर्वी यकृतातून जातो.',
      },
    ],
    relatedTests: ['ALT (SGPT)', 'AST (SGOT)', 'Bilirubin', 'GGT', 'Albumin'],
    whatAffectsIt: {
      en: ['Sugary drinks & excess weight', 'Alcohol intake', 'Over-the-counter painkillers', 'Viral hepatitis'],
      hi: ['मीठे पेय व बढ़ा वज़न', 'शराब का सेवन', 'बिना सलाह दर्द की दवाइयाँ', 'वायरल हेपेटाइटिस'],
      mr: ['गोड पेये व वाढलेले वजन', 'मद्यपान', 'अतिरिक्त वेदनाशामक औषधे', 'कावीळ / हेपेटायटीस'],
    },
    source: {
      label: 'NIH MedlinePlus — ALT Blood Test',
      url: 'https://medlineplus.gov/lab-tests/alt-blood-test/',
    },
  },
  {
    markerId: 'creatinine',
    primaryMesh: 'kidney_left',
    accentHex: '#A78BFA',
    badgeClasses: 'bg-violet-500/15 text-violet-200 border-violet-400/35',
    organName: {
      en: 'Kidneys',
      hi: 'किडनी (गुर्दे)',
      mr: 'मूत्रपिंड (किडनी)',
    },
    whatItDoes: {
      en: 'Two bean-shaped filters that clear daily waste, balance salts and water, and help keep blood pressure steady.',
      hi: 'दो प्राकृतिक फ़िल्टर जो रोज़ाना खून से अपशिष्ट हटाते हैं, पानी-नमक संतुलित रखते हैं और ब्लड प्रेशर संभालते हैं।',
      mr: 'दोन नैसर्गिक गाळण्या ज्या रक्तातील टाकाऊ पदार्थ काढतात, पाणी-क्षार संतुलन ठेवतात आणि रक्तदाब नियंत्रित करतात.',
    },
    ftu: {
      name: 'Renal Corpuscle & Nephron',
      detail: {
        en: 'Over 1 million microscopic sieves per kidney that filter creatinine and excess salts while keeping proteins in blood.',
        hi: 'हर किडनी में 10 लाख से ज़्यादा सूक्ष्म नेफ्रॉन फ़िल्टर जो क्रिएटिनिन निकालते हैं और ज़रूरी प्रोटीन बचाते हैं।',
        mr: 'प्रत्येक किडनीमध्ये १० लाखांहून अधिक नेफ्रॉन्स जे क्रिएटिनिन गाळतात आणि आवश्यक प्रथिने रक्तात टिकवून ठेवतात.',
      },
    },
    facts: [
      {
        en: 'Healthy kidneys filter roughly 150 to 180 liters of blood plasma every day to produce 1–2 liters of urine.',
        hi: 'स्वस्थ किडनी हर दिन लगभग 150 से 180 लीटर रक्त प्लाज़्मा फ़िल्टर करके 1–2 लीटर पेशाब बनाती हैं।',
        mr: 'निरोगी किडन्या दररोज सुमारे १५० ते १८० लिटर रक्त गाळतात आणि १–२ लिटर लघवी तयार करतात.',
      },
      {
        en: 'Each kidney holds about one million tiny filtering units called nephrons working silently together.',
        hi: 'हर किडनी में लगभग दस लाख सूक्ष्म नेफ्रॉन फ़िल्टर एक साथ चुपचाप काम करते हैं।',
        mr: 'प्रत्येक किडनीमध्ये सुमारे दहा लाख सूक्ष्म नेफ्रॉन्स शांतपणे गाळण्याचे काम करतात.',
      },
      {
        en: 'Controlling blood pressure and blood sugar is the single strongest long-term shield for kidney health.',
        hi: 'ब्लड प्रेशर और शुगर को नियंत्रण में रखना किडनी की सुरक्षा का सबसे मजबूत उपाय है।',
        mr: 'रक्तदाब आणि साखर नियंत्रणात ठेवणे हे किडनीच्या आरोग्याचे सर्वात मोठे कवच आहे.',
      },
    ],
    relatedTests: ['Serum Creatinine', 'eGFR', 'Blood Urea (BUN)', 'Uric Acid', 'Urine ACR'],
    whatAffectsIt: {
      en: ['Hydration & salt intake', 'Blood pressure control', 'Blood sugar stability', 'Frequent NSAID painkillers'],
      hi: ['पर्याप्त पानी व कम नमक', 'ब्लड प्रेशर नियंत्रण', 'शुगर का संतुलन', 'लगातार दर्द निवारक गोलियाँ'],
      mr: ['पुरेसे पाणी व कमी मीठ', 'रक्तदाब नियंत्रण', 'साखरेचे संतुलन', 'वारंवार वेदनाशामक गोळ्या'],
    },
    source: {
      label: 'NIH NIDDK — Your Kidneys & How They Work',
      url: 'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work',
    },
  },
  {
    markerId: 'hemoglobin',
    primaryMesh: 'lungs',
    accentHex: '#38BDF8',
    badgeClasses: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
    organName: {
      en: 'Lungs & Oxygenated Blood',
      hi: 'फेफड़े और रक्त में ऑक्सीजन',
      mr: 'फुफ्फुसे आणि रक्तातील ऑक्सिजन',
    },
    whatItDoes: {
      en: 'Draws fresh oxygen into red blood cells via hemoglobin and clears carbon dioxide with every breath.',
      hi: 'हर साँस के साथ ताज़ा ऑक्सीजन को हीमोग्लोबिन के ज़रिए खून में भरते हैं और कार्बन डाइऑक्साइड बाहर निकालते हैं।',
      mr: 'प्रत्येक श्वासासोबत ताजा ऑक्सिजन हिमोग्लोबिनद्वारे रक्तात पोहोचवते आणि कार्बन डायऑक्साइड बाहेर टाकते.',
    },
    ftu: {
      name: 'Pulmonary Alveoli & Splenic Pulp',
      detail: {
        en: 'Microscopic lung air sacs load oxygen onto hemoglobin while the spleen recycles aging red blood cells.',
        hi: 'फेफड़ों के सूक्ष्म वायुकोष हीमोग्लोबिन में ऑक्सीजन भरते हैं और प्लीहा (स्प्लीन) पुरानी रक्त कोशिकाएँ रीसायकल करती है।',
        mr: 'फुफ्फुसातील वायुकोष हिमोग्लोबिनमध्ये ऑक्सिजन भरतात आणि प्लीहा जुन्या लाल रक्तपेशींचा पुनर्वापर करते.',
      },
    },
    facts: [
      {
        en: 'Your lungs contain roughly 300 to 500 million tiny air sacs (alveoli) — spread flat, they cover a tennis court.',
        hi: 'आपके फेफड़ों में लगभग 30 से 50 करोड़ सूक्ष्म वायुकोष होते हैं — फैलाने पर एक टेनिस कोर्ट के बराबर।',
        mr: 'फुफ्फुसांमध्ये सुमारे ३० ते ५० कोटी सूक्ष्म वायुकोष असतात — ते पसरवल्यास टेनिस कोर्टइतके क्षेत्रफळ होते.',
      },
      {
        en: 'Iron-rich foods paired with vitamin C (like lemon or amla) help your body absorb iron more smoothly.',
        hi: 'आयरन वाले भोजन के साथ विटामिन C (जैसे नींबू या आंवला) लेने से शरीर आयरन बेहतर सोखता है।',
        mr: 'लोहयुक्त अन्नासोबत लिंबू किंवा आवळा (व्हिटॅमिन सी) घेतल्यास लोह चांगले शोषले जाते.',
      },
      {
        en: 'Every red blood cell carries around 250 million hemoglobin molecules delivering oxygen from head to toe.',
        hi: 'हर लाल रक्त कोशिका में लगभग 25 करोड़ हीमोग्लोबिन अणु पूरे शरीर में ऑक्सीजन ले जाते हैं।',
        mr: 'प्रत्येक लाल रक्तपेशीमध्ये सुमारे २५ कोटी हिमोग्लोबिन रेणू संपूर्ण शरीराला ऑक्सिजन पोहोचवतात.',
      },
    ],
    relatedTests: ['Hemoglobin', 'CBC', 'MCV', 'Serum Ferritin', 'Vitamin B12'],
    whatAffectsIt: {
      en: ['Iron, B12 & folate intake', 'Clean air & local AQI', 'Deep breathing & cardio', 'Hydration'],
      hi: ['आयरन, B12 और फोलेट', 'साफ़ हवा और स्थानीय AQI', 'प्राणायाम व व्यायाम', 'पर्याप्त पानी'],
      mr: ['लोह, B12 आणि फोलेट', 'स्वच्छ हवा आणि स्थानिक AQI', 'प्राणायाम व व्यायाम', 'पुरेसे पाणी'],
    },
    source: {
      label: 'NIH MedlinePlus — Hemoglobin Test',
      url: 'https://medlineplus.gov/lab-tests/hemoglobin-test/',
    },
  },
  {
    markerId: 'b12',
    primaryMesh: 'brain',
    accentHex: '#38BDF8',
    badgeClasses: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35',
    organName: {
      en: 'Brain & Nervous System',
      hi: 'मस्तिष्क और तंत्रिका तंत्र',
      mr: 'मेंदू आणि मज्जासंस्था',
    },
    whatItDoes: {
      en: 'Coordinates thought, memory, mood, and nerve signals across your entire body using protected nerve fibers.',
      hi: 'पूरे शरीर में सोच, याददाश्त, ऊर्जा और नसों के संकेतों का संतुलन बनाए रखता है।',
      mr: 'विचार, स्मरणशक्ती, ऊर्जा आणि संपूर्ण शरीरातील मज्जातंतूंचे संदेश नियंत्रित करते.',
    },
    ftu: {
      name: 'Cerebral Cortex & Myelin Sheath',
      detail: {
        en: 'Vitamin B12 maintains myelin — the protective insulation around brain and nerve fibers that keeps signals fast.',
        hi: 'विटामिन बी12 माइलिन नामक सुरक्षात्मक परत बनाए रखता है, जिससे दिमाग और नसों के संकेत तेज़ रहते हैं।',
        mr: 'जीवनसत्त्व बी१२ मज्जातंतूंवरील मायलिन हे संरक्षक आवरण टिकवते, ज्यामुळे मेंदूचे संदेश वेगवान राहतात.',
      },
    },
    facts: [
      {
        en: 'Your brain uses roughly 20% of your body’s total oxygen and energy despite making up only ~2% of body weight.',
        hi: 'दिमाग शरीर के कुल वज़न का लगभग 2% है, फिर भी शरीर की लगभग 20% ऑक्सीजन और ऊर्जा इस्तेमाल करता है।',
        mr: 'मेंदू शरीराच्या वजनाच्या फक्त २% असूनही शरीरातील सुमारे २०% ऑक्सिजन आणि ऊर्जा वापरतो.',
      },
      {
        en: 'Vitamin B12 is naturally absent from unfortified plant foods, making low B12 very common across Indian vegetarian diets.',
        hi: 'शाकाहारी भोजन में विटामिन बी12 कम मिलता है, इसलिए भारतीय परिवारों में इसका स्तर कम मिलना आम बात है।',
        mr: 'वनस्पतीजन्य अन्नात बी१२ नसल्यामुळे भारतीय शाकाहारी कुटुंबांमध्ये बी१२ ची कमतरता खूप सामान्य आहे.',
      },
      {
        en: 'Low B12 can show up as fatigue, brain fog, or tingling in feet long before anemia appears on a CBC.',
        hi: 'बी12 कम होने पर थकान, ध्यान भटकना या पैरों में झुनझुनी जैसे संकेत एनीमिया से पहले ही दिख सकते हैं।',
        mr: 'बी१२ कमी असल्यास ॲनिमिया दिसण्याआधीच थकवा, विसरभोळेपणा किंवा पायात मुंग्या येणे अशी लक्षणे दिसू शकतात.',
      },
    ],
    relatedTests: ['Vitamin B12', 'Folate (B9)', 'Homocysteine', 'CBC (MCV)', 'Vitamin D'],
    whatAffectsIt: {
      en: ['Vegetarian diet without fortification', 'Long-term acid blockers or metformin', 'Gut absorption', 'Sleep & stress'],
      hi: ['शाकाहारी आहार', 'लंबे समय से एसिडिटी या शुगर की दवा', 'आँतों का अवशोषण', 'नींद और तनाव'],
      mr: ['शाकाहारी आहार', 'अॅसिडिटी किंवा मधुमेहाची दीर्घ औषधे', 'आतड्यांची शोषणक्षमता', 'झोप आणि ताण'],
    },
    source: {
      label: 'NIH MedlinePlus — Vitamin B12 Level',
      url: 'https://medlineplus.gov/lab-tests/vitamin-b12-level/',
    },
  },
];

export function getOrganKnowledgeByMarkerId(id: BodyAtlasMarker['id']): OrganKnowledgeEntry {
  return ORGAN_KNOWLEDGE.find((entry) => entry.markerId === id) ?? ORGAN_KNOWLEDGE[0];
}

export interface HealthQuizQuestion {
  id: string;
  question: string;
  targetMarkerId: BodyAtlasMarker['id'];
  options: ReadonlyArray<{
    id: BodyAtlasMarker['id'];
    label: string;
  }>;
  explanation: string;
}

export const HEALTH_IQ_QUIZ: ReadonlyArray<HealthQuizQuestion> = [
  {
    id: 'q-hba1c',
    question: 'Which marker tracks your average blood sugar over the last 3 months?',
    targetMarkerId: 'hba1c',
    options: [
      { id: 'hba1c', label: 'HbA1c (Pancreas & sugar)' },
      { id: 'alt', label: 'ALT / SGPT (Liver)' },
      { id: 'creatinine', label: 'Creatinine (Kidneys)' },
    ],
    explanation: 'HbA1c measures glucose attached to red blood cells over ~90 days, giving a steadier view than one fasting reading.',
  },
  {
    id: 'q-creatinine',
    question: 'Which organ silently filters 150–180 liters of blood plasma daily and is checked by Creatinine?',
    targetMarkerId: 'creatinine',
    options: [
      { id: 'ldl', label: 'Heart & Arteries' },
      { id: 'creatinine', label: 'Kidneys' },
      { id: 'hemoglobin', label: 'Lungs' },
    ],
    explanation: 'Your kidneys filter daily muscle waste (creatinine) into urine — steady creatinine and blood pressure protect them.',
  },
  {
    id: 'q-liver',
    question: 'Which internal organ performs 500+ jobs and is checked by ALT (SGPT)?',
    targetMarkerId: 'alt',
    options: [
      { id: 'hba1c', label: 'Pancreas' },
      { id: 'hemoglobin', label: 'Lungs' },
      { id: 'alt', label: 'Liver' },
    ],
    explanation: 'The liver processes nutrients and medicines and is the only internal organ able to regenerate tissue.',
  },
  {
    id: 'q-b12',
    question: 'Which blood marker protects brain nerve signals and is frequently borderline low in Indian vegetarian diets?',
    targetMarkerId: 'b12',
    options: [
      { id: 'ldl', label: 'LDL Cholesterol' },
      { id: 'b12', label: 'Vitamin B12 (Brain & Nerves)' },
      { id: 'creatinine', label: 'Creatinine' },
    ],
    explanation: 'Vitamin B12 maintains myelin insulation around nerves and supports red blood cells — routine testing catches low levels early.',
  },
];
