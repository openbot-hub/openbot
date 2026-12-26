import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/startup";

export const messages = {
  "startup.failedTitle": "OpenBot açılamadı",
  "startup.failedBody":
    "{message}\n\nYerel verilerinize dokunulmadı, silinmedi ya da üzerine yazılmadı. Kurtarma adımları için sorun giderme rehberine göz atın.",
  "startup.damagedDataBody":
    "Bu bilgisayardaki OpenBot verileri hasarlı ve OpenBot bu verileri açamıyor. Yerel verileriniz sıfırlanmadı veya üzerine yazılmadı.\n\nOpenBot veri klasörünü silmeyin. Yeniden denemeden önce klasörün bir kopyasını alın. OpenBot birkaç denemeden sonra da açılmazsa bir kurtarma penceresi gösterir. Orada tanılamayı dışa aktarabilir ve dosyayı raporunuzla gönderebilirsiniz.",
  "startup.folderLinkBrokenBody":
    "OpenBot’un açılması için bu klasör gerekli:\n{path}\n\nBu bir bağlantı ve OpenBot, bağlantının gösterdiği klasörü açamıyor:\n{target}\n\nBu klasör başka bir sürücüdeyse sürücüyü bağlayın. Klasörü taşıdıysanız veya yeniden adlandırdıysanız eski hâline getirin. Ardından OpenBot’u yeniden açın.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.folderIsFileBody":
    "OpenBot’un açılması için burada bir klasör gerekli, ancak bu ada sahip bir dosya var:\n{path}\n\nDosyayı başka bir yere taşıyın. Klasörü taşıdıysanız veya yeniden adlandırdıysanız eski hâline getirin. Ardından OpenBot’u yeniden açın.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.archiveChangedTitle": "OpenBot dosyaları değiştirildi",
  "startup.archiveChangedBody":
    "Başka bir program OpenBot’un app.asar dosyasını değiştirdi. OpenBot şu an çalışıyor, ancak kapattıktan sonra açılmayacak.\n\nOnarmak için OpenBot’u yeniden yükleyin. Yerel verileriniz korunur.",
  "startup.archiveChangedDownload": "OpenBot’u indir",
  "startup.filesDamagedBody":
    "Bazı OpenBot dosyaları hasarlı veya eksik.\n\nOnarmak için OpenBot’u yeniden yükleyin. Yerel verileriniz korunur.",
  "startup.newerDataUpdatingTitle": "OpenBot güncelleniyor",
  "startup.newerDataUpdatingBody":
    "OpenBot’un daha yeni bir sürümü verilerinizi kaydetti. OpenBot en son sürümü yüklüyor ve ardından yeniden açılacak.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.newerDataTitle": "En son OpenBot’u yükleyin",
  "startup.newerDataBody":
    "OpenBot’un daha yeni bir sürümü verilerinizi kaydetti ve bu sürüm ({version}) onları açamıyor. Verilerinizi açmak için en son sürümü yükleyin.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.newerDataDownload": "OpenBot’u indir",
  "startup.newerDataGuide": "Kılavuzu aç",
  "startup.newerDataQuit": "Çık",
  "startup.newerDataLoopTitle": "En son OpenBot açılmadı",
  "startup.newerDataLoopBody":
    "OpenBot’un daha yeni bir sürümü verilerinizi kaydetti ve bu sürüm ({version}) onları açamıyor. OpenBot {loopVersion} art arda birkaç kez açılmadan durdu, bu yüzden yeniden yüklenmiyor.\n\n{loopVersion} sürümünden daha yeni bir sürüm çıktığında onu yükleyin. Yardım almak için kılavuzu açın.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.newerDataReleases": "Sürümleri göster",
  "startup.windowBlockedTitle": "OpenBot penceresini açamadı",
  "startup.windowBlockedBody":
    "Bu bilgisayardaki güvenlik yazılımı muhtemelen OpenBot penceresini durdurdu. OpenBot'un en son sürümünü yükleyin, ardından yeniden başlatın. OpenBot yine açılmazsa, güvenlik yazılımınızda OpenBot.exe dosyasını güvenilir uygulama olarak ekleyin. Windows Güvenliği'ndeki Akıllı Uygulama Denetimi'nde bunun için bir ayar yoktur.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.windowBlockedUpdatingBody":
    "Bu bilgisayardaki güvenlik yazılımı muhtemelen OpenBot penceresini durdurdu. OpenBot en son sürümü yüklüyor ve ardından yeniden açılacak.\n\nYerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  "startup.recoveryWindowTitle": "OpenBot kurtarma",
  "startup.recoveryTitle": "OpenBot açılmadı",
  "startup.recoveryBody": {
    one: "OpenBot {version}, açılmadan önce art arda {count} kez durdu. Yerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
    other:
      "OpenBot {version}, açılmadan önce art arda {count} kez durdu. Yerel verileriniz sıfırlanmadı veya üzerine yazılmadı.",
  },
  "startup.recoveryHint":
    "Yeniden deneyin veya açılan son sürümü yükleyin. Yardım almak için tanılamayı dışa aktarın ve dosyayı raporunuzla gönderin.",
  "startup.recoveryHintLatest":
    "OpenBot verilerinizi açabilen daha eski bir sürüm bulamadı. Yeniden deneyin veya en son sürümü yükleyin. Yardım almak için tanılamayı dışa aktarın ve dosyayı raporunuzla gönderin.",
  "startup.recoveryHintDamagedData":
    "Bu bilgisayardaki OpenBot verileri hasarlı. OpenBot'un başka bir sürümü de bu verileri açamaz. Veri klasörünü silmeyin: açın ve bir kopyasını alın. Ardından tanılamayı dışa aktarın ve dosyayı raporunuzla gönderin.",
  "startup.recoveryRetry": "Yeniden dene",
  "startup.recoveryPreviousVersion": "Önceki sürümü indir",
  "startup.recoveryLatestVersion": "En son sürümü indir",
  "startup.recoveryExportDiagnostics": "Tanılamayı dışa aktar",
  "startup.recoveryOpenDataFolder": "Veri klasörünü aç",
  "startup.recoveryQuit": "Çık",
  "startup.recoveryDiagnosticsSaved": "Tanılama dosyası kaydedildi.",
  "startup.recoveryActionFailed": "OpenBot bu işlemi yapamadı.",
  "startup.databaseCheckTitle": "Veritabanı denetleniyor",
  "startup.databaseCheckBody":
    "OpenBot açılmadan önce verilerinizi denetliyor. Büyük bir veritabanında bu birkaç dakika sürebilir.",
} as const satisfies PartialTranslation<typeof source>;
