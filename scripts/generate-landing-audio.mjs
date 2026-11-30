#!/usr/bin/env node
/**
 * One-off generator for static landing-page voice clips (EN / HI / MR) via Google Cloud TTS.
 * Uses local `gcloud auth print-access-token` and sends `x-goog-user-project: aegis-health-app-90697`
 * so no API key or secret is ever stored in the repository.
 *
 * Usage:
 *   node scripts/generate-landing-audio.mjs
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(REPO_ROOT, 'public', 'audio', 'landing');
const GCP_QUOTA_PROJECT = process.env.AEGIS_GCP_PROJECT || 'aegis-health-app-90697';

const GCLOUD_CANDIDATES = [
  process.env.GCLOUD_BIN,
  '/Users/chate/.gemini/antigravity/bin/gcloud',
  'gcloud',
].filter(Boolean);

const VOICES = {
  en: { languageCode: 'en-IN', name: 'en-IN-Wavenet-D', speakingRate: 0.96 },
  hi: { languageCode: 'hi-IN', name: 'hi-IN-Wavenet-A', speakingRate: 0.96 },
  mr: { languageCode: 'mr-IN', name: 'mr-IN-Wavenet-A', speakingRate: 0.96 },
};

const CLIPS = [
  {
    id: 'hba1c',
    en: 'Pancreas and blood sugar. HbA1c shows your average blood sugar over the past three months. At 5.8 percent, it sits just above the usual cutoff of 5.7 percent, which is a gentle early nudge rather than an emergency. Ask your doctor whether repeating this test in three months or adjusting daily meals and walking makes sense for you.',
    hi: 'पैंक्रियाज और ब्लड शुगर। HbA1c पिछले तीन महीनों की औसत शुगर बताता है। 5.8 प्रतिशत सामान्य 5.7 की सीमा से थोड़ा ही ऊपर है। घबराने की बात नहीं है, लेकिन अभी ध्यान देना अच्छा है। अपने डॉक्टर से पूछें कि क्या तीन महीने बाद दोबारा जाँच और खान-पान या टहलने में छोटे बदलाव सही रहेंगे।',
    mr: 'स्वादुपिंड आणि रक्तातील साखर. HbA1c गेल्या तीन महिन्यांतील रक्तातील साखरेची सरासरी दाखवते. ५.८ टक्के ही पातळी ५.७ या नेहमीच्या मर्यादेपेक्षा किंचित जास्त आहे. ही काळजीची नव्हे तर लवकर लक्ष देण्याची खूण आहे. तीन महिन्यांनी पुन्हा चाचणी करावी का आणि आहार किंवा चालण्यात छोटे बदल उपयुक्त ठरतील का, हे तुमच्या डॉक्टरांना विचारा.',
  },
  {
    id: 'ldl',
    en: 'Heart and blood vessels. LDL carries cholesterol through your bloodstream. When it stays elevated over years, it can slowly build up inside blood vessel walls around the heart. Ask your doctor what LDL target fits your age and family history, and whether food habits alone are enough right now.',
    hi: 'हृदय और रक्त वाहिकाएं। LDL वह कोलेस्ट्रॉल है जो खून में घूमता है। लंबे समय तक इसका स्तर ज़्यादा रहने पर यह हृदय की नसों में धीरे-धीरे जम सकता है। अपने डॉक्टर से पूछें कि आपकी उम्र और पारिवारिक इतिहास के हिसाब से सही LDL लक्ष्य क्या होना चाहिए।',
    mr: 'हृदय आणि रक्तवाहिन्या. LDL रक्तातून कोलेस्ट्रॉल वाहून नेते. दीर्घकाळ ते जास्त राहिल्यास हृदयाच्या रक्तवाहिन्यांमध्ये हळूहळू साचू शकते. तुमच्या वयानुसार आणि कौटुंबिक इतिहास पाहता LDL चे योग्य उद्दिष्ट काय असावे, हे तुमच्या डॉक्टरांकडून जाणून घ्या.',
  },
  {
    id: 'alt',
    en: 'Liver. ALT is an enzyme made mostly inside the liver. A value of 34 sits squarely within the standard reference range, suggesting calm liver cells on this test. If you take regular medicines or supplements, share your full list with your doctor at your next routine checkup.',
    hi: 'लिवर। ALT या SGPT मुख्य रूप से लिवर में बनने वाला एंजाइम है। 34 का मान सामान्य सीमा के अंदर है, जो इस रिपोर्ट में शांत और सामान्य संकेत है। यदि आप नियमित दवाइयाँ या सप्लीमेंट लेते हैं, तो अगली जाँच में उनकी पूरी सूची डॉक्टर को दिखाएं।',
    mr: 'यकृत. ALT किंवा SGPT हे प्रामुख्याने यकृतात तयार होणारे एन्झाइम आहे. ३४ ही पातळी सामान्य मर्यादेच्या आत आहे, जी या अहवालातील दिलासादायक नोंद आहे. तुम्ही नियमित औषधे किंवा सप्लिमेंट्स घेत असाल, तर पुढील भेटीत त्यांची संपूर्ण यादी डॉक्टरांना दाखवा.',
  },
  {
    id: 'creatinine',
    en: 'Kidneys. Creatinine is an everyday waste product from muscle activity that healthy kidneys filter out into urine. At 0.9, this reading sits right in the middle of the expected range. Ask your doctor how your creatinine pairs with your hydration, blood pressure, and urine check over time.',
    hi: 'किडनी। क्रिएटिनिन मांसपेशियों से बनने वाला सामान्य अपशिष्ट है जिसे किडनी पेशाब के ज़रिए बाहर निकालती है। 0.9 का स्तर सामान्य सीमा के बीच में है। अपने डॉक्टर से पूछें कि समय के साथ यह रिपोर्ट आपके ब्लड प्रेशर और पानी पीने की आदत के साथ कैसी दिखती है।',
    mr: 'मूत्रपिंड. क्रिएटिनिन हा स्नायूंपासून तयार होणारा नेहमीचा टाकाऊ पदार्थ आहे, जो किडनी लघवीवाटे बाहेर टाकते. ०.९ ही पातळी अगदी सामान्य मर्यादेत आहे. तुमच्या रक्तदाबाच्या आणि पाण्याच्या सवयींच्या तुलनेत ही पातळी कशी आहे, हे डॉक्टरांना विचारून ठेवा.',
  },
  {
    id: 'hemoglobin',
    en: 'Blood and lungs. Hemoglobin is the protein in red blood cells that carries oxygen from your lungs to every organ. At 13.8, this sample reading is inside the typical adult range. If you still feel unusually tired, ask your doctor whether iron or vitamin B12 levels are worth checking too.',
    hi: 'रक्त और फेफड़े। हीमोग्लोबिन लाल रक्त कणिकाओं का प्रोटीन है जो फेफड़ों से पूरे शरीर तक ऑक्सीजन पहुँचाता है। 13.8 का मान सामान्य वयस्क सीमा के अंदर है। अगर फिर भी थकान ज़्यादा महसूस होती हो, तो डॉक्टर से आयरन या विटामिन बी12 की जाँच के बारे में पूछें।',
    mr: 'रक्त आणि फुफ्फुसे. हिमोग्लोबिन हे लाल रक्तपेशींमधील प्रथिन आहे जे फुफ्फुसांपासून संपूर्ण शरीराला ऑक्सिजन पुरवते. १३.८ ही पातळी सामान्य मर्यादेत आहे. तरीही नेहमीपेक्षा जास्त थकवा जाणवत असल्यास, लोह किंवा जीवनसत्त्व बी१२ तपासण्याबाबत डॉक्टरांना विचारा.',
  },
  {
    id: 'b12',
    en: 'Brain and nerves. Vitamin B12 protects nerve coatings in your brain and spine and helps build healthy red blood cells. At 215, this sample sits near the lower cutoff, which is very common in vegetarian households. Ask your doctor if your energy, focus, or tingling in fingers warrants a B12 supplement or follow-up check.',
    hi: 'मस्तिष्क और नसें। विटामिन बी12 दिमाग और नसों की सुरक्षा करता है और स्वस्थ रक्त कोशिकाएँ बनाने में मदद करता है। 215 का स्तर निचली सीमा के पास है, जो भारतीय शाकाहारी खान-पान में काफ़ी आम है। यदि थकान, एकाग्रता में कमी या हाथों-पैरों में झुनझुनी रहती हो, तो डॉक्टर से बी12 सप्लीमेंट के बारे में पूछें।',
    mr: 'मेंदू आणि मज्जातंतू. जीवनसत्त्व बी१२ मेंदू व मज्जातंतूंचे संरक्षण करते आणि निरोगी लाल रक्तपेशी तयार करते. २१५ ही पातळी खालच्या मर्यादेजवळ आहे, जी भारतीय शाकाहारी आहारात खूप सामान्यपणे आढळते. थकवा, लक्ष कमी लागणे किंवा हातापायांना मुंग्या येणे अशी लक्षणे असल्यास बी१२ पूरक औषधाबाबत डॉक्टरांना विचारा.',
  },
];

function getAccessToken() {
  const args = ['auth', 'print-access-token'];
  if (process.env.AEGIS_GCP_ACCOUNT) {
    args.push(`--account=${process.env.AEGIS_GCP_ACCOUNT}`);
  }
  for (const bin of GCLOUD_CANDIDATES) {
    try {
      const token = execFileSync(bin, args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      if (token) return token;
    } catch {
      // try next candidate
    }
  }
  throw new Error('Could not obtain gcloud access token. Run `gcloud auth login` first.');
}

async function synthesize(token, text, voice) {
  const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-goog-user-project': GCP_QUOTA_PROJECT,
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: voice.languageCode,
        name: voice.name,
      },
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate: voice.speakingRate,
        pitch: 0,
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Cloud TTS failed (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  if (!data.audioContent) {
    throw new Error('Cloud TTS response missing audioContent');
  }
  return Buffer.from(data.audioContent, 'base64');
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const token = getAccessToken();

  let totalBytes = 0;
  for (const clip of CLIPS) {
    for (const lang of ['en', 'hi', 'mr']) {
      const outPath = path.join(OUTPUT_DIR, `${clip.id}-${lang}.mp3`);
      const buf = await synthesize(token, clip[lang], VOICES[lang]);
      fs.writeFileSync(outPath, buf);
      totalBytes += buf.length;
      const kb = (buf.length / 1024).toFixed(1);
      console.log(`✔ ${path.relative(REPO_ROOT, outPath)} (${kb} KB)`);
    }
  }
  console.log(`\nGenerated 15 static clips (${(totalBytes / 1024).toFixed(1)} KB total).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
