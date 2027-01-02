import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/mcp";

export const messages = {
  "error.mcp.publicAddressUnavailable":
    "Die öffentliche HTTPS-Adresse ist nicht bereit. Versuche es in einer Minute erneut.",
  "error.mcp.invitationForMembers":
    "Diese Einladung ist für eine Person, die einem Server beitritt. Wähle „Server hinzufügen“, dann „Server beitreten“ und füge sie dort ein.",
  "error.mcp.invitationInvalid":
    "Das ist keine vollständige Einmal-Einladung. Kopiere die ganze Einladung vom anderen Server und füge sie erneut ein.",
  "error.mcp.invitationRefused":
    "Diese Einladung funktioniert nicht mehr. Sie gilt nur einmal und nur wenige Minuten. Bitte den Eigentümer des anderen Servers um eine neue.",
  "error.mcp.invitationUnreachable":
    "OpenBot konnte keine Verbindung zum anderen Server herstellen. Prüfe, ob er online ist, und versuche es erneut. Wenn das nicht hilft, bitte den Eigentümer um eine neue Einladung.",
  "error.mcp.invitationNotSaved":
    "OpenBot konnte die Verbindung nicht speichern, und diese Einladung ist jetzt verbraucht. Bitte den Eigentümer des anderen Servers um eine neue.",
  "error.mcp.invitationServerLimit":
    "OpenBot hat bereits die maximale Anzahl an MCP-Servern. Entferne einen und verbinde dich dann erneut. Diese Einladung ist noch nicht verbraucht.",
  "error.mcp.linkOwner":
    "Die Server lassen sich nicht verknüpfen. Prüfe, ob beide im selben Eigentümerkonto veröffentlicht sind.",
  "error.mcp.linkCheckFailed": "OpenBot konnte die Serverkonten nicht prüfen. Versuche es später erneut.",
  "error.mcp.linkUnavailable":
    "Dieser Server lässt sich nicht mit anderen Servern verknüpfen. Veröffentliche ihn zuerst in deinem Konto.",
  "error.mcp.linkUnpublished":
    "{name} lässt sich nicht mit anderen Servern verknüpfen. Öffne auf dem Computer dieses Servers Servereinstellungen > Mitglieder und aktiviere Server veröffentlichen.",
  "error.mcp.linkCallNotSent":
    "Der Aufruf wurde nicht ausgeführt, weil dieser Server keine Verbindung zum verknüpften Server herstellen konnte. Ein neuer Versuch ist sicher. Wenn das weiterhin passiert, prüfe, ob der andere Server online ist und unter „Server links“ noch als verknüpft angezeigt wird.",
  "error.mcp.linkCallUnconfirmed":
    "Die Antwort des verknüpften Servers ist nicht angekommen. Die Aktion kann abgeschlossen sein. Prüfe zuerst das Ergebnis. Wenn sie nicht ausgeführt wurde, wiederhole den Aufruf mit derselben requestId.",
  "error.mcp.linkCallUnlinked":
    "Der Aufruf wurde nicht ausgeführt, weil der andere Server nicht mehr mit diesem Server verknüpft ist. Eine Person kann die Verknüpfung unter „Server links“ wieder einschalten.",
  "error.mcp.linkDataTooLarge":
    "Die Anfrage oder ihre Antwort ist zu groß für eine Serververknüpfung. Sende oder lies weniger Daten pro Aufruf. Wenn der Aufruf etwas ändert, prüfe zuerst das Ergebnis.",
  "error.mcp.redirectByName": "Diese Adresse ist nicht über ihren Namen erreichbar.",
  "error.mcp.redirectNotSignIn": "Diese Adresse gehört nicht zu einer Anmeldung.",
  "error.mcp.redirectRefused": "Die Anmeldung wurde abgelehnt. Kehre zu OpenBot zurück und versuche es erneut.",
  "error.mcp.redirectNoSignIn":
    "Diese Anmeldung ist nicht mehr aktiv. Geh zurück zu OpenBot und starte die Anmeldung erneut.",
  "error.mcp.redirectNotWaiting":
    "OpenBot auf diesem Computer wartet nicht auf diese Anmeldung. Wenn du sie in der OpenBot-Web-App, in der Handy-App oder auf einem anderen Computer gestartet hast, kopiere die vollständige Adresse dieser Seite aus der Adressleiste und füge sie dort im Anmeldefenster ein. Wenn du sie auf diesem Computer gestartet hast, geh zurück zu OpenBot und starte die Anmeldung erneut.",
  "error.mcp.redirectSignedIn": "OpenBot ist angemeldet. Du kannst dieses Fenster schließen.",
  "error.mcp.redirectNotSaved":
    "Die Anmeldung wurde nicht abgeschlossen. Gehe zurück zu OpenBot, um den Grund zu sehen.",
  "error.mcp.signInFileUnreadable": "Die MCP-Anmeldedatei ist nicht lesbar.",
  "error.mcp.signInFileTooLarge": "Die MCP-Anmeldedatei ist zu groß.",
  "error.mcp.unsupported": "Dieser Server unterstützt keine MCP-Server.",
  "error.mcp.signInOnHost": "Die Anmeldung bei einem MCP-Server funktioniert nur in OpenBot auf dem Host-Computer.",
  "error.mcp.signInPageOnServer":
    "Diese Anmeldeseite öffnet sich nur auf dem Server. Bitte einen Eigentümer oder Admin des Servers, sich anzumelden.",
  "error.mcp.signInPageOnServerSwitch":
    "Diese Anmeldeseite öffnet sich nur auf dem Server. Wechsle zu diesem Server und wähle dann erneut „Anmelden“.",
  "error.mcp.signInAppUnsupported": "Dieser Server unterstützt keine Anmelde-Apps. Aktualisiere OpenBot auf dem Host.",
  "error.mcp.redirectRelayed": "OpenBot hat die Anmeldung an den Server gesendet. Du kannst dieses Fenster schließen.",
  "error.mcp.relayEnded": "Diese Anmeldung ist beendet. Starte sie erneut.",
  "error.mcp.signInLinkNotReady": "Die Anmeldeseite ist noch nicht geöffnet. Versuche es gleich noch einmal.",
  "error.mcp.relayNoState":
    "Die Anmeldeseite des Servers schützt ihre Rückkehradresse nicht, darum öffnet OpenBot sie nicht auf diesem Computer.",
  "error.mcp.relayAddressInvalid":
    "Das ist nicht die Adresse am Ende dieser Anmeldung. Kopiere die vollständige Adresse aus dem Browser.",
} as const satisfies PartialTranslation<typeof source>;
