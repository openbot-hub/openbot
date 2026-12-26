import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/auth";

export const messages = {
  "error.auth.serviceUnavailable":
    "OpenBot hesap hizmetine ulaşamadı. API'nin çalıştığından emin olun ve tekrar deneyin.",
  "error.auth.sessionTimeout":
    "OpenBot zamanında yanıt vermedi. İnternet bağlantınızı kontrol edin, ardından yeniden deneyin.",
  "error.auth.networkBlocked":
    "Bu ağdaki bir güvenlik duvarı veya proxy, OpenBot'un {host} adresine ulaşmasını engelledi. Ağ yöneticinizden {host} adresine izin vermesini isteyin, ardından tekrar deneyin.",
  "error.auth.signInFirst": "Önce OpenBot'a giriş yapın.",
  "error.auth.signInRequired": "Oturum açmak gerekiyor.",
  "error.auth.chatColorUnavailable": "Hesap hizmeti henüz sohbet renklerini desteklemiyor. Daha sonra yeniden deneyin.",
  "error.auth.accountChangedDuringRegister": "Bu sunucu kaydedilirken oturum açılan hesap değişti.",
  "error.auth.hostCredentialUnavailable":
    "Uzak ana makine kimlik bilgisi kullanılamıyor. Ana makineyi yeniden kaydedin.",
  "error.auth.codeNotVerified": "Oturum açma kodu doğrulanamadı.",
  "error.auth.earlierCodeExpired": "Bu kodun süresi doldu. En yeni e-postanızdaki kodu kullanın.",
  "error.auth.serviceError": "Hesap hizmeti bir hata döndürdü.",
  "error.auth.serviceUnreachable":
    "OpenBot hesap hizmetine ulaşamadı. Bağlantınızı kontrol edin, ardından tekrar deneyin.",
  "error.auth.serviceTimeout": "Hesap hizmeti zamanında yanıt vermedi. Tekrar deneyin.",
  "error.auth.serviceStatus": "Hesap hizmeti bir hata döndürdü ({status}). Daha sonra tekrar deneyin.",
  "error.auth.invalidHostedServer": "Hesap hizmeti geçersiz bir barındırılan sunucu döndürdü.",
  "error.auth.invalidServerClaim": "Hesap hizmeti geçersiz bir sunucu kodu döndürdü.",
  "error.auth.invalidAccountDeletion": "Hesap hizmeti geçersiz bir hesap silme durumu döndürdü.",
  "error.auth.codeNotSent": "OpenBot oturum açma kodunu gönderemedi.",
  "error.auth.emailUndeliverable":
    "Bu adrese gönderilen e-posta geri döndü. Adresi kontrol edin veya başka bir e-posta kullanın.",
  "error.auth.hostedServerSessionProtected":
    "Bu sunucunun oturumunun bağlantısı kesilemez. Sunucuyu silmek için Faturalama’yı açın.",
  "error.auth.deliveryTimeout":
    "OpenBot teslimatı zamanında doğrulayamadı. Kod yine de gelebilir; yeniden göndermeden önce teslimatı kontrol edin.",
  "error.auth.deliveryInterrupted":
    "OpenBot teslimatı doğrulamadan bağlantı sona erdi. Başka bir kod göndermemek için teslimatı kontrol edin.",
  "error.auth.deliveryUnknown":
    "OpenBot oturum açma kodunun gönderilip gönderilmediğini doğrulayamadı. Yeniden göndermeden önce teslimatı kontrol edin.",
  "error.auth.companySignInFailed": "Şirket girişi tamamlanmadı. Tekrar deneyin.",
  "error.auth.companySignInCancelled": "Şirket girişi iptal edildi.",
  "error.auth.companySignInTimeout": "Şirket girişi çok uzun sürdü. Giriş sayfasını yeniden açın.",
  "error.auth.companySignInRefused": "Şirketinizdeki giriş iptal edildi veya reddedildi.",
  "error.auth.companySignInDomainMismatch": "Şirket hesabının e-postası, kurulumda olmayan bir alan adında.",
  "error.auth.companySignInAccountDisabled": "Şirketiniz bu hesabı kapattı. Yöneticinize danışın.",
  "error.auth.companySignInOff": "Bu e-posta için şirket girişi kapalı.",
  "error.auth.companySignInEmailMissing": "Şirket hesabınız doğrulanmış bir e-posta adresi vermedi.",
  "error.auth.companySignInUnavailable": "Bu OpenBot, şirket girişi için tarayıcı açamıyor.",
  "error.auth.companySignInProviderRejected": "Sağlayıcı, istemci kimliğini veya gizli anahtarı kabul etmedi.",
  "error.auth.companySignInTokenInvalid": "Sağlayıcı, OpenBot'un doğrulayamadığı bir giriş bilgisi verdi.",
  "error.auth.companySignInProviderUnreachable": "Şirket giriş sağlayıcısı yanıt vermedi.",
  "error.auth.companySignInDomainTaken": "Bu alan adlarından biri zaten başka bir sunucu üzerinden giriş yapıyor.",
  "error.auth.companySignInNoServer": "Şirket girişini kurmadan önce bu sunucuyu başlatın.",
  "error.auth.browserExtensionNotListed":
    "OpenBot bu uzantıyı tanımıyor. İptal'e tıklayın ve OpenBot'u Chrome Web Mağazası'ndan yükleyin. E-posta kodunu yalnızca bu uzantıyı OpenBot'un GitHub deposundan aldıysanız kullanın.",
} as const satisfies PartialTranslation<typeof source>;
