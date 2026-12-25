# Eyes On Radar

Tarayıcıda oynanan, hikâyeli, birinci şahıs bir oyun (Three.js + Vite, GitHub Pages). MISY2213 Web Design and Programming projesi.

## Kurallar
- **Dil:** Oyunun içindeki her metin ve ses İngilizce.
- **Lisans:** Yeniden dağıtıma izin veren her lisans olur (CC0, CC-BY, MIT, Apache, OFL). Başka oyundan sökülmüş modeller olmaz. Dosyayı eklediğin anda `CREDITS.md` ya da `AUDIO_CREDITS.md` satırını yaz (ad, yazar, link, lisans, değişiklik).
- **Gemi:** Kamara, koridor ve command center tek parçadır; açık kapılardan yürünür, ışınlanma ve geçiş sahnesi yoktur. Yerleşim `src/ship/plan.js` ve `tools/ship/layout.mjs`; değişince `npm run ship`. Geminin dışı `src/ship/outside.js`.
- **Oyun:** Sahneler `src/game/mission1*.js`, son sahne `src/game/evening.js`, sıra `src/game/story.js`.
- **Ses:** Replikler ElevenLabs ile üretilir (`npm run eleven`), gerçek bir kişinin sesi kopyalanmaz.
- **Performans:** Low, dahili ekran kartında en az 30 FPS. İlk açılış en çok 12 MB, toplam en çok 60 MB.

## Yayın
`main` dalına her push https://hectorasoobi.github.io/eyes-on-radar/ adresini günceller. Komutlar: `npm run dev`, `npm run build`, `npm run preview`.

## Her değişiklikten sonra
Build al, tarayıcıda oyna, konsolu kontrol et.
