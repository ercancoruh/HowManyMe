import type { Dictionary } from "@/i18n/types"

export const trDictionary: Dictionary = {
  appTitle: "HowManyMe",
  documentTitle:
    "HowManyMe — Bir ülkede kaç kişi seninle aynı özelliklere sahip?",
  metaDescription:
    "Seçtiğin ülke nüfusuna göre, işaretlediğin özellikleri paylaşan kişi sayısını tahmin eder.",
  appSubtitle:
    "Bir ülke seç; seçtiğin özellikleri o ülkede paylaşan kişi sayısını tahmin edelim.",
  languageLabel: "Dil",
  themeLabel: "Tema",
  themeLight: "Açık",
  themeDark: "Koyu",
  stepLabel: "Adım",
  ofLabel: "/",
  nextButton: "İleri",
  backButton: "Geri",
  skipButton: "Atla",
  finishButton: "Sonucu göster",
  restartButton: "Baştan başla",
  restartConfirmTitle: "Baştan başlansın mı?",
  restartConfirmBody: "Bu sekmedeki yanıtlar silinir.",
  restartConfirmAction: "Baştan başla",
  restartCancel: "Vazgeç",
  shareButton: "Sonucu paylaş",
  shareCopied: "Kopyalandı",
  shareNote:
    "Bağlantı bu sonucu açar. Adres çubuğunda durur ve sayfa isteği olarak gönderilmez.",
  shareDialogTitle: "Sonucu paylaş",
  shareDialogBody:
    "Kart bu sonucu gösterir. Bağlantı açılınca aynı sayı gelir.",
  shareDownload: "İndir",
  shareCopyLink: "Bağlantıyı kopyala",
  selectPrompt: "Bir seçenek seç",
  noSearchResult: "Sonuç bulunamadı.",
  resultTitle: "Tahminimiz",
  resultDescription: "Bu yalnızca bir tahmindir.",
  estimatedPeople: "Tahmini kişi",
  oneInLabel: "Yaklaşık {n} kişiden 1",
  estimateScope: "{country} · nüfus yılı {year}",
  confidenceLabel: "Güven",
  confidenceLow: "Düşük",
  confidenceMedium: "Orta",
  confidenceHigh: "Yüksek",
  rangeLabel: "Duyarlılık bandı",
  rangeHint:
    "Seçilen her olasılık yaklaşık %15 genişletilip birleştirilir. Bu bir güven aralığı değildir.",
  assumptionsTitle: "Hesaplama yöntemi",
  assumptionsBody:
    "Seçilen olasılıklar çarpılır, sonra {alpha} kuvvetine yükseltilir. 1'den küçük bir üs, 1'den küçük olasılığı büyütür. Bu, birlikte görülen özellikleri dengelemek içindir ve tek bir cevap seçildiğinde de geçerlidir. Taban, {country} nüfusudur (nüfus yılı {year}). Yaş seçilince eğitim ve boy o yaşa göre hesaplanır. 15 yaş altında sigara, evlilik ve alkol sorulmaz; 15 yaşından itibaren o yaşa göre hesaplanır. Medeni halde ülkede takvim varsa cinsiyet de kullanılır.",
  countryStepTitle: "İlk soru: Ülke",
  countryStepBody:
    "Tahmin bu ülkenin nüfusunu kullanır. Sonraki sorular da o ülkenin olasılıklarını kullanır.",
  continueButton: "Devam et",
  loadingCountry: "Ülke verisi yükleniyor…",
  datasetLoadError: "Bu ülkenin verisi yüklenemedi.",
  syntheticTraitNote:
    "Bu bir telefon payıdır, kişi payı değil, bu yüzden sayı değişmez.",
  syntheticExcludedNote: "Sayıya dahil değil:",
  sourceLabel: "Kaynak",
  yearLabel: "Veri yılı",
  choicesSoFarTitle: "Şu ana kadar verdiğin yanıtlar",
  skippedStepLabel: "Atlandı",
  progressPersistHint:
    "Seçimler, sayfayı yenileyene, ayrılana veya baştan başlayana kadar bu sekmede kalır. Sonuç bağlantısı yalnızca bağlantıdaki yanıtları geri getirir.",
  noAnswersYet: "Henüz yanıt yok — seçtiklerin burada listelenir.",
  liveEstimateTitle: "Canlı tahmin",
  estimateNoteBaseline: "Hiç özellik seçilmedi. {country} nüfusu gösteriliyor.",
  estimateNoteExtremelyRare:
    "Beklenen sayı bir kişinin altında. Bu, modeldeki ortalama beklenen değerdir.",
}
