import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/mcp";

export const messages = {
  "error.mcp.publicAddressUnavailable": "Herkese açık HTTPS adresi hazır değil. Bir dakika sonra tekrar deneyin.",
  "error.mcp.invitationForMembers":
    "Bu davet, bir sunucuya katılan kişi içindir. “Sunucu ekle”yi, ardından “Sunucuya katıl”ı seçin ve daveti oraya yapıştırın.",
  "error.mcp.invitationInvalid":
    "Bu, eksiksiz bir tek kullanımlık davet değil. Davetin tamamını diğer sunucudan kopyalayıp yeniden yapıştırın.",
  "error.mcp.invitationRefused":
    "Bu davet artık çalışmıyor. Davet bir kez ve yalnızca birkaç dakika çalışır. Diğer sunucunun sahibinden yeni bir davet isteyin.",
  "error.mcp.invitationUnreachable":
    "OpenBot diğer sunucuya bağlanamadı. Çevrimiçi olduğunu kontrol edip tekrar deneyin. Sorun sürerse sahibinden yeni bir davet isteyin.",
  "error.mcp.invitationNotSaved":
    "OpenBot bağlantıyı kaydedemedi ve bu davet artık kullanıldı. Diğer sunucunun sahibinden yeni bir davet isteyin.",
  "error.mcp.invitationServerLimit":
    "OpenBot'ta zaten en fazla sayıda MCP sunucusu var. Birini kaldırıp yeniden bağlanın. Bu davet henüz kullanılmadı.",
  "error.mcp.linkOwner": "Bu sunucular bağlanamıyor. İkisinin de aynı sahip hesabında yayımlandığını kontrol edin.",
  "error.mcp.linkCheckFailed": "OpenBot sunucu hesaplarını doğrulayamadı. Daha sonra tekrar deneyin.",
  "error.mcp.linkUnavailable": "Bu sunucu diğer sunucularla bağlanamıyor. Önce hesabınızda yayınlayın.",
  "error.mcp.linkUnpublished":
    "{name} diğer sunucularla bağlanamıyor. O sunucunun bilgisayarında Sunucunun ayarları > Katılımcılar bölümünü açın ve “Bu sunucuyu yayınla” seçeneğini etkinleştirin.",
  "error.mcp.linkCallNotSent":
    "Bu sunucu bağlantılı sunucuya bağlanamadığı için çağrı çalışmadı. Tekrar denemek güvenlidir. Sorun devam ederse diğer sunucunun çevrimiçi olduğunu ve “Server links” bölümünde hâlâ bağlantılı göründüğünü kontrol edin.",
  "error.mcp.linkCallUnconfirmed":
    "Bağlantılı sunucunun yanıtı ulaşmadı. İşlem tamamlanmış olabilir. Önce sonucunu kontrol edin. Çalışmadıysa çağrıyı aynı requestId ile tekrarlayın.",
  "error.mcp.linkCallUnlinked":
    "Diğer sunucu artık bu sunucuya bağlantılı olmadığı için çağrı çalışmadı. Bir kişi bağlantıyı “Server links” bölümünden yeniden açabilir.",
  "error.mcp.linkDataTooLarge":
    "İstek veya yanıtı bir sunucu bağlantısı için çok büyük. Tek çağrıda daha az veri gönderin veya okuyun. Çağrı bir değişiklik yapıyorsa önce sonucunu kontrol edin.",
  "error.mcp.redirectByName": "Bu adrese ada göre ulaşılamıyor.",
  "error.mcp.redirectNotSignIn": "Bu adres bir giriş işleminin parçası değil.",
  "error.mcp.redirectRefused": "Oturum açma reddedildi. OpenBot'a dönüp tekrar deneyin.",
  "error.mcp.redirectNoSignIn":
    "Bu oturum açma işlemi artık etkin değil. OpenBot'a dönün ve oturum açmayı yeniden başlatın.",
  "error.mcp.redirectNotWaiting":
    "Bu bilgisayardaki OpenBot bu oturum açma işlemini beklemiyor. İşlemi OpenBot web uygulamasında, telefon uygulamasında veya başka bir bilgisayarda başlattıysanız, bu sayfanın tam adresini adres çubuğundan kopyalayın ve oradaki oturum açma penceresine yapıştırın. İşlemi bu bilgisayarda başlattıysanız, OpenBot'a dönün ve oturum açmayı yeniden başlatın.",
  "error.mcp.redirectSignedIn": "OpenBot'ta oturum açıldı. Bu pencereyi kapatabilirsiniz.",
  "error.mcp.redirectNotSaved": "Oturum açma tamamlanmadı. Nedenini görmek için OpenBot'a dönün.",
  "error.mcp.signInFileUnreadable": "MCP giriş dosyası okunamadı.",
  "error.mcp.signInFileTooLarge": "MCP giriş dosyası fazla büyük.",
  "error.mcp.unsupported": "Bu sunucu MCP sunucularını desteklemiyor.",
  "error.mcp.signInOnHost": "Bir MCP sunucusunda oturum açma yalnızca ana makinedeki OpenBot'ta çalışır.",
  "error.mcp.signInPageOnServer":
    "Bu oturum açma sayfası yalnızca sunucuda açılır. Sunucunun sahibinden veya yöneticisinden oturum açmasını isteyin.",
  "error.mcp.signInPageOnServerSwitch":
    "Bu oturum açma sayfası yalnızca sunucuda açılır. Bu sunucuya geçin, ardından yeniden Oturum aç'ı seçin.",
  "error.mcp.signInAppUnsupported":
    "Bu sunucu oturum açma uygulamalarını desteklemiyor. Ana makinedeki OpenBot'u güncelleyin.",
  "error.mcp.redirectRelayed": "OpenBot oturum açmayı sunucuya gönderdi. Bu pencereyi kapatabilirsiniz.",
  "error.mcp.relayEnded": "Bu oturum açma sona erdi. Yeniden başlatın.",
  "error.mcp.signInLinkNotReady": "Giriş sayfası henüz açılmadı. Biraz sonra yeniden dene.",
  "error.mcp.relayNoState":
    "Sunucunun oturum açma sayfası dönüş adresini korumuyor, bu yüzden OpenBot onu bu bilgisayarda açmaz.",
  "error.mcp.relayAddressInvalid": "Bu, bu oturum açmanın sonundaki adres değil. Tarayıcıdan tam adresi kopyalayın.",
} as const satisfies PartialTranslation<typeof source>;
