import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.unavailable": "Bu bilgisayarda güvenli parola deposu yok, bu yüzden Kasa öğe kaydedemiyor.",
  "error.vault.unreadable": "Kasa dosyası okunamıyor. Yeniden kullanmak için Kasayı sıfırlayın.",
  "error.vault.tooLarge": "Kasa dolu. Bazı öğeleri silip tekrar deneyin.",
  "error.vault.itemMissing": "Bu öğe artık Kasada değil.",
  "error.vault.valueTooLong": "Bir değer çok uzun.",
  "error.vault.websiteInvalid": "HTTP veya HTTPS bir web adresi girin.",
  "error.vault.passwordRequired": "Bir parola girin.",
  "error.vault.twoStepKeyInvalid":
    "Bu bir iki adımlı doğrulama anahtarı değil. Sitenin kurulum anahtarını veya otpauth:// bağlantısını girin.",
  "error.vault.cardNumberInvalid": "Geçerli bir kart numarası girin.",
  "error.vault.securityCodeInvalid": "3 veya 4 haneli bir güvenlik kodu girin.",
  "error.vault.expiryInvalid": "Geçerli bir son kullanma ayı ve yılı girin.",
  "error.vault.contactEmpty": "Bir ad, adres, telefon numarası veya e-posta adresi girin.",
  "error.vault.contactMissing": "Fatura iletişim kaydı artık Kasada değil.",
  "error.vault.apiKeyRequired": "Bir API anahtarı girin.",
  "error.vault.apiKeyNameInvalid":
    "Büyük A–Z harfleri, rakam ve _ içeren, harfle başlayan bir değişken adı girin; örneğin OPENAI_API_KEY.",
  "error.vault.apiKeyNameTaken": "Kasada bu değişken adıyla zaten bir API anahtarı var.",
  "error.vault.apiKeyAgentTaken": "Seçtiğiniz bir ajanda bu değişken adıyla zaten bir API anahtarı var.",
  "error.vault.agentsRequired": "En az bir ajan seçin.",
  "error.vault.csvInvalid": "Bu dosya CSV biçiminde bir parola dışa aktarımı değil.",
  "error.vault.csvTooLarge": "CSV dosyası çok büyük.",
  "error.vault.csvRowTooLarge":
    "CSV dosyasındaki bir öğe {size} KB'den büyük. Notlarını veya öğeyi dosyadan silip dosyayı yeniden içe aktarın.",
  "error.vault.csvListTooLarge":
    "Bu dosyada bu sunucunun Kasası için çok fazla giriş bilgisi var, bu yüzden hiçbir şey içe aktarılmadı. Kasa bir sunucudan {limit} öğe gösterebilir; öğelerin notları uzunsa daha az. Daha az giriş bilgisi veya daha kısa notlar içeren bir dosya içe aktarın.",
  "error.vault.csvListFull": {
    one: "Kasa bu dosyadan {count} giriş bilgisi içe aktardı, kalanlara yer yok. Bir sunucudan {limit} öğe gösterebilir; öğelerin notları uzunsa daha az. Bazı öğeleri silip dosyayı yeniden içe aktarın.",
    other:
      "Kasa bu dosyadan {count} giriş bilgisi içe aktardı, kalanlara yer yok. Bir sunucudan {limit} öğe gösterebilir; öğelerin notları uzunsa daha az. Bazı öğeleri silip dosyayı yeniden içe aktarın.",
  },
  "error.vault.csvPartlyImported": {
    one: "{reason} Kasa bu hatadan önce {count} giriş bilgisi içe aktardı. Diğerlerini eklemek için dosyayı yeniden içe aktarın. Kasa zaten olanları atlar.",
    other:
      "{reason} Kasa bu hatadan önce {count} giriş bilgisi içe aktardı. Diğerlerini eklemek için dosyayı yeniden içe aktarın. Kasa zaten olanları atlar.",
  },
} as const satisfies PartialTranslation<typeof source>;
