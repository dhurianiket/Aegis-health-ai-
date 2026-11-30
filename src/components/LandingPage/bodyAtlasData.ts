export type AtlasLanguage = 'en' | 'hi' | 'mr';

export type AtlasMarkerStatus = 'normal' | 'attention';

export interface AtlasLanguageOption {
  code: AtlasLanguage;
  label: string;
  nativeLabel: string;
  speechLang: string;
  ttsVoiceName: string;
}

export interface AtlasCameraTarget {
  /** Camera vertical target on the 1.824m NIH standing body (meters) */
  camY: number;
  /** Camera Z distance from origin (meters) */
  zoom: number;
  /** Target horizontal rotation in radians */
  rotY: number;
}

export interface AtlasLocalizedCopy {
  organTitle: string;
  headline: string;
  plainSummary: string;
  askDoctor: string;
}

export interface BodyAtlasMarker {
  id: 'hba1c' | 'ldl' | 'alt' | 'creatinine' | 'hemoglobin' | 'b12';
  label: string;
  shortTag: string;
  value: string;
  range: string;
  status: AtlasMarkerStatus;
  statusLabel: string;
  /** Mesh names present inside /models/nih-human-anatomy.glb */
  meshNames: ReadonlyArray<string>;
  camera: AtlasCameraTarget;
  copy: Record<AtlasLanguage, AtlasLocalizedCopy>;
  audioSrc: Record<AtlasLanguage, string>;
}

export const ATLAS_LANGUAGES: ReadonlyArray<AtlasLanguageOption> = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLang: 'en-IN',
    ttsVoiceName: 'en-IN-Wavenet-D',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLang: 'hi-IN',
    ttsVoiceName: 'hi-IN-Wavenet-A',
  },
  {
    code: 'mr',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    speechLang: 'mr-IN',
    ttsVoiceName: 'mr-IN-Wavenet-A',
  },
];

export const BODY_ATLAS_MARKERS: ReadonlyArray<BodyAtlasMarker> = [
  {
    id: 'hba1c',
    label: 'HbA1c',
    shortTag: '3-month blood sugar',
    value: '5.8%',
    range: 'Below 5.7%',
    status: 'attention',
    statusLabel: 'Pay attention',
    meshNames: ['pancreas'],
    camera: { camY: 0.24, zoom: 1.54, rotY: -0.22 },
    copy: {
      en: {
        organTitle: 'Pancreas & blood sugar',
        headline: 'Slightly above the usual range',
        plainSummary:
          'HbA1c shows your average blood sugar over the past three months. At 5.8%, it sits just above the usual cutoff of 5.7%, which is a gentle early nudge rather than an emergency.',
        askDoctor:
          'Ask your doctor whether repeating this test in three months or adjusting daily meals and walking makes sense for you.',
      },
      hi: {
        organTitle: 'पैंक्रियाज और ब्लड शुगर',
        headline: 'सामान्य सीमा से थोड़ा ऊपर',
        plainSummary:
          'HbA1c पिछले तीन महीनों की औसत शुगर बताता है। 5.8 प्रतिशत सामान्य 5.7 की सीमा से थोड़ा ही ऊपर है। घबराने की बात नहीं है, लेकिन अभी ध्यान देना अच्छा है।',
        askDoctor:
          'अपने डॉक्टर से पूछें कि क्या तीन महीने बाद दोबारा जाँच और खान-पान या टहलने में छोटे बदलाव सही रहेंगे।',
      },
      mr: {
        organTitle: 'स्वादुपिंड आणि रक्तातील साखर',
        headline: 'नेहमीच्या मर्यादेपेक्षा थोडे जास्त',
        plainSummary:
          'HbA1c गेल्या तीन महिन्यांतील रक्तातील साखरेची सरासरी दाखवते. ५.८ टक्के ही पातळी ५.७ या नेहमीच्या मर्यादेपेक्षा किंचित जास्त आहे. ही काळजीची नव्हे तर लवकर लक्ष देण्याची खूण आहे.',
        askDoctor:
          'तीन महिन्यांनी पुन्हा चाचणी करावी का आणि आहार किंवा चालण्यात छोटे बदल उपयुक्त ठरतील का, हे तुमच्या डॉक्टरांना विचारा.',
      },
    },
    audioSrc: {
      en: '/audio/landing/hba1c-en.mp3',
      hi: '/audio/landing/hba1c-hi.mp3',
      mr: '/audio/landing/hba1c-mr.mp3',
    },
  },
  {
    id: 'ldl',
    label: 'LDL Cholesterol',
    shortTag: 'Heart & arteries',
    value: '142 mg/dL',
    range: 'Below 100 mg/dL',
    status: 'attention',
    statusLabel: 'Pay attention',
    meshNames: ['heart', 'vasculature'],
    camera: { camY: 0.42, zoom: 1.52, rotY: 0.26 },
    copy: {
      en: {
        organTitle: 'Heart & blood vessels',
        headline: 'Higher than the ideal target',
        plainSummary:
          'LDL carries cholesterol through your bloodstream. When it stays elevated over years, it can slowly build up inside blood vessel walls around the heart.',
        askDoctor:
          'Ask your doctor what LDL target fits your age and family history, and whether food habits alone are enough right now.',
      },
      hi: {
        organTitle: 'हृदय और रक्त वाहिकाएं',
        headline: 'आदर्श स्तर से कुछ ज़्यादा',
        plainSummary:
          'LDL वह कोलेस्ट्रॉल है जो खून में घूमता है। लंबे समय तक इसका स्तर ज़्यादा रहने पर यह हृदय की नसों में धीरे-धीरे जम सकता है।',
        askDoctor:
          'अपने डॉक्टर से पूछें कि आपकी उम्र और पारिवारिक इतिहास के हिसाब से सही LDL लक्ष्य क्या होना चाहिए।',
      },
      mr: {
        organTitle: 'हृदय आणि रक्तवाहिन्या',
        headline: 'आदर्श पातळीपेक्षा काहीसे जास्त',
        plainSummary:
          'LDL रक्तातून कोलेस्ट्रॉल वाहून नेते. दीर्घकाळ ते जास्त राहिल्यास हृदयाच्या रक्तवाहिन्यांमध्ये हळूहळू साचू शकते.',
        askDoctor:
          'तुमच्या वयानुसार आणि कौटुंबिक इतिहास पाहता LDL चे योग्य उद्दिष्ट काय असावे, हे तुमच्या डॉक्टरांकडून जाणून घ्या.',
      },
    },
    audioSrc: {
      en: '/audio/landing/ldl-en.mp3',
      hi: '/audio/landing/ldl-hi.mp3',
      mr: '/audio/landing/ldl-mr.mp3',
    },
  },
  {
    id: 'alt',
    label: 'ALT (SGPT)',
    shortTag: 'Liver check',
    value: '34 U/L',
    range: '7 – 56 U/L',
    status: 'normal',
    statusLabel: 'In range',
    meshNames: ['liver'],
    camera: { camY: 0.30, zoom: 1.52, rotY: -0.42 },
    copy: {
      en: {
        organTitle: 'Liver',
        headline: 'Comfortably inside the usual range',
        plainSummary:
          'ALT is an enzyme made mostly inside the liver. A value of 34 U/L sits squarely within the standard reference range, suggesting calm liver cells on this test.',
        askDoctor:
          'If you take regular medicines or supplements, share your full list with your doctor at your next routine checkup.',
      },
      hi: {
        organTitle: 'लिवर',
        headline: 'सामान्य सीमा के भीतर है',
        plainSummary:
          'ALT या SGPT मुख्य रूप से लिवर में बनने वाला एंजाइम है। 34 का मान सामान्य सीमा के अंदर है, जो इस रिपोर्ट में शांत और सामान्य संकेत है।',
        askDoctor:
          'यदि आप नियमित दवाइयाँ या सप्लीमेंट लेते हैं, तो अगली जाँच में उनकी पूरी सूची डॉक्टर को दिखाएं।',
      },
      mr: {
        organTitle: 'यकृत (लिव्हर)',
        headline: 'नेहमीच्या सामान्य मर्यादेत आहे',
        plainSummary:
          'ALT किंवा SGPT हे प्रामुख्याने यकृतात तयार होणारे एन्झाइम आहे. ३४ ही पातळी सामान्य मर्यादेच्या आत आहे, जी या अहवालातील दिलासादायक नोंद आहे.',
        askDoctor:
          'तुम्ही नियमित औषधे किंवा सप्लिमेंट्स घेत असाल, तर पुढील भेटीत त्यांची संपूर्ण यादी डॉक्टरांना दाखवा.',
      },
    },
    audioSrc: {
      en: '/audio/landing/alt-en.mp3',
      hi: '/audio/landing/alt-hi.mp3',
      mr: '/audio/landing/alt-mr.mp3',
    },
  },
  {
    id: 'creatinine',
    label: 'Creatinine',
    shortTag: 'Kidney filter',
    value: '0.9 mg/dL',
    range: '0.7 – 1.2 mg/dL',
    status: 'normal',
    statusLabel: 'In range',
    meshNames: ['kidney_left', 'kidney_right'],
    camera: { camY: 0.22, zoom: 1.58, rotY: 0.56 },
    copy: {
      en: {
        organTitle: 'Kidneys',
        headline: 'Filtering normally on this report',
        plainSummary:
          'Creatinine is an everyday waste product from muscle activity that healthy kidneys filter out into urine. At 0.9 mg/dL, this reading sits right in the middle of the expected range.',
        askDoctor:
          'Ask your doctor how your creatinine pairs with your hydration, blood pressure, and urine check over time.',
      },
      hi: {
        organTitle: 'किडनी',
        headline: 'इस रिपोर्ट में सामान्य सीमा में है',
        plainSummary:
          'क्रिएटिनिन मांसपेशियों से बनने वाला सामान्य अपशिष्ट है जिसे किडनी पेशाब के ज़रिए बाहर निकालती है। 0.9 का स्तर सामान्य सीमा के बीच में है।',
        askDoctor:
          'अपने डॉक्टर से पूछें कि समय के साथ यह रिपोर्ट आपके ब्लड प्रेशर और पानी पीने की आदत के साथ कैसी दिखती है।',
      },
      mr: {
        organTitle: 'मूत्रपिंड (किडनी)',
        headline: 'या अहवालात सामान्य मर्यादेत आहे',
        plainSummary:
          'क्रिएटिनिन हा स्नायूंपासून तयार होणारा नेहमीचा टाकाऊ पदार्थ आहे, जो किडनी लघवीवाटे बाहेर टाकते. ०.९ ही पातळी अगदी सामान्य मर्यादेत आहे.',
        askDoctor:
          'तुमच्या रक्तदाबाच्या आणि पाण्याच्या सवयींच्या तुलनेत ही पातळी कशी आहे, हे डॉक्टरांना विचारून ठेवा.',
      },
    },
    audioSrc: {
      en: '/audio/landing/creatinine-en.mp3',
      hi: '/audio/landing/creatinine-hi.mp3',
      mr: '/audio/landing/creatinine-mr.mp3',
    },
  },
  {
    id: 'hemoglobin',
    label: 'Hemoglobin',
    shortTag: 'Oxygen in blood',
    value: '13.8 g/dL',
    range: '13.5 – 17.5 g/dL',
    status: 'normal',
    statusLabel: 'In range',
    meshNames: ['vasculature', 'lungs', 'spleen'],
    camera: { camY: 0.44, zoom: 1.62, rotY: -0.10 },
    copy: {
      en: {
        organTitle: 'Blood & lungs',
        headline: 'Steady oxygen carrying level',
        plainSummary:
          'Hemoglobin is the protein in red blood cells that carries oxygen from your lungs to every organ. At 13.8 g/dL, this sample reading is inside the typical adult range.',
        askDoctor:
          'If you still feel unusually tired, ask your doctor whether iron or vitamin B12 levels are worth checking too.',
      },
      hi: {
        organTitle: 'रक्त और फेफड़े',
        headline: 'ऑक्सीजन पहुँचाने का स्तर सामान्य है',
        plainSummary:
          'हीमोग्लोबिन लाल रक्त कणिकाओं का प्रोटीन है जो फेफड़ों से पूरे शरीर तक ऑक्सीजन पहुँचाता है। 13.8 का मान सामान्य वयस्क सीमा के अंदर है।',
        askDoctor:
          'अगर फिर भी थकान ज़्यादा महसूस होती हो, तो डॉक्टर से आयरन या विटामिन बी12 की जाँच के बारे में पूछें।',
      },
      mr: {
        organTitle: 'रक्त आणि फुफ्फुसे',
        headline: 'ऑक्सिजन वाहून नेण्याची पातळी सामान्य आहे',
        plainSummary:
          'हिमोग्लोबिन हे लाल रक्तपेशींमधील प्रथिन आहे जे फुफ्फुसांपासून संपूर्ण शरीराला ऑक्सिजन पुरवते. १३.८ ही पातळी सामान्य मर्यादेत आहे.',
        askDoctor:
          'तरीही नेहमीपेक्षा जास्त थकवा जाणवत असल्यास, लोह किंवा जीवनसत्त्व बी१२ तपासण्याबाबत डॉक्टरांना विचारा.',
      },
    },
    audioSrc: {
      en: '/audio/landing/hemoglobin-en.mp3',
      hi: '/audio/landing/hemoglobin-hi.mp3',
      mr: '/audio/landing/hemoglobin-mr.mp3',
    },
  },
  {
    id: 'b12',
    label: 'Vitamin B12',
    shortTag: 'Brain & nerve energy',
    value: '215 pg/mL',
    range: '200 – 900 pg/mL',
    status: 'attention',
    statusLabel: 'Borderline low',
    meshNames: ['brain'],
    camera: { camY: 0.64, zoom: 1.72, rotY: 0.16 },
    copy: {
      en: {
        organTitle: 'Brain & nerves',
        headline: 'Low-normal — common in Indian diets',
        plainSummary:
          'Vitamin B12 protects nerve coatings in your brain and spine and helps build healthy red blood cells. At 215 pg/mL, this sample sits near the lower cutoff, which is very common in vegetarian households.',
        askDoctor:
          'Ask your doctor if your energy, focus, or tingling in fingers warrants a B12 supplement or follow-up check.',
      },
      hi: {
        organTitle: 'मस्तिष्क और नसें',
        headline: 'सामान्य की निचली सीमा के करीब',
        plainSummary:
          'विटामिन बी12 दिमाग और नसों की सुरक्षा करता है और स्वस्थ रक्त कोशिकाएँ बनाने में मदद करता है। 215 का स्तर निचली सीमा के पास है, जो भारतीय शाकाहारी खान-पान में काफ़ी आम है।',
        askDoctor:
          'यदि थकान, एकाग्रता में कमी या हाथों-पैरों में झुनझुनी रहती हो, तो डॉक्टर से बी12 सप्लीमेंट के बारे में पूछें।',
      },
      mr: {
        organTitle: 'मेंदू आणि मज्जातंतू',
        headline: 'सामान्य मर्यादेच्या खालच्या बाजूला',
        plainSummary:
          'जीवनसत्त्व बी१२ मेंदू व मज्जातंतूंचे संरक्षण करते आणि निरोगी लाल रक्तपेशी तयार करते. २१५ ही पातळी खालच्या मर्यादेजवळ आहे, जी भारतीय शाकाहारी आहारात खूप सामान्यपणे आढळते.',
        askDoctor:
          'थकवा, लक्ष कमी लागणे किंवा हातापायांना मुंग्या येणे अशी लक्षणे असल्यास बी१२ पूरक औषधाबाबत डॉक्टरांना विचारा.',
      },
    },
    audioSrc: {
      en: '/audio/landing/b12-en.mp3',
      hi: '/audio/landing/b12-hi.mp3',
      mr: '/audio/landing/b12-mr.mp3',
    },
  },
];

export function getMarkerById(id: BodyAtlasMarker['id']): BodyAtlasMarker {
  return BODY_ATLAS_MARKERS.find((m) => m.id === id) ?? BODY_ATLAS_MARKERS[0];
}

export function findMarkerByMeshName(meshName: string): BodyAtlasMarker | undefined {
  return BODY_ATLAS_MARKERS.find((m) => m.meshNames.includes(meshName));
}

export function buildSpokenExplanation(marker: BodyAtlasMarker, lang: AtlasLanguage): string {
  const localized = marker.copy[lang];
  return `${localized.organTitle}. ${localized.plainSummary} ${localized.askDoctor}`;
}
