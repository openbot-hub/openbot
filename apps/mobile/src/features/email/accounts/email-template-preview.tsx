import {
  type EmailDesignPicture,
  type EmailDesignSignatureCard,
  renderEmailDesign,
  renderSignatureCardEmail,
} from "@openbot/brand/email-designs";
import type { EmailSignatureCard, EmailTemplatePicture, EmailTemplateStyle } from "@openbot/contracts/ipc";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { isAndroid } from "@/shared/lib/platform";

const PAGE_ADDRESS = "about:blank";
const SETTLE_MS = 250;
const MIN_HEIGHT = 240;
const MAX_HEIGHT = 1_600;
const HEIGHT_REPORT = `(()=>{const root=document.documentElement;let last=-1,queued=false;const report=()=>{queued=false;const height=Math.ceil(root.getBoundingClientRect().height);if(height===last)return;last=height;window.ReactNativeWebView.postMessage(String(height));};const queue=()=>{if(queued)return;queued=true;requestAnimationFrame(report);};new ResizeObserver(queue).observe(root);report();})();true;`;

function designPicture(picture: EmailTemplatePicture | null, uri: string | null): EmailDesignPicture | null {
  return picture && uri ? { src: uri, width: picture.width, height: picture.height } : null;
}

export interface PreviewCard {
  card: EmailSignatureCard;
  logoUri: string | null;
}

function designCard(preview: PreviewCard | null | undefined): EmailDesignSignatureCard | null {
  return preview ? { ...preview.card, logo: designPicture(preview.card.logo, preview.logoUri) } : null;
}

export function EmailTemplatePreview({
  style,
  subject,
  text,
  logoUri,
  pictureUri,
  card,
  label,
}: {
  style: EmailTemplateStyle;
  subject: string;
  text: string;
  logoUri: string | null;
  pictureUri: string | null;
  card?: PreviewCard | null;
  label: string;
}) {
  const html = useMemo(
    () =>
      renderEmailDesign({
        design: style.design,
        color: style.color,
        subject,
        text,
        logo: designPicture(style.logo, logoUri),
        picture: designPicture(style.picture, pictureUri),
        card: designCard(card),
      }).html,
    [style.design, style.color, style.logo, style.picture, subject, text, logoUri, pictureUri, card],
  );
  return <EmailHtmlPreview html={html} label={label} />;
}

export function EmailCardPreview({
  subject,
  text,
  card,
  label,
}: {
  subject: string;
  text: string;
  card: PreviewCard;
  label: string;
}) {
  const html = useMemo(() => {
    const designed = designCard(card);
    return designed ? renderSignatureCardEmail({ subject, text, card: designed }) : "";
  }, [subject, text, card]);
  return <EmailHtmlPreview html={html} label={label} />;
}

export function EmailHtmlPreview({ html, label }: { html: string; label: string }) {
  const [shown, setShown] = useState(html);
  const [height, setHeight] = useState(MIN_HEIGHT);
  useEffect(() => {
    const timer = setTimeout(() => setShown(html), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [html]);
  return (
    <View className="overflow-hidden rounded-grouped" style={{ height }} pointerEvents="none">
      <WebView
        source={{ html: shown, baseUrl: PAGE_ADDRESS }}
        originWhitelist={["*"]}
        incognito={!isAndroid}
        domStorageEnabled={false}
        thirdPartyCookiesEnabled={false}
        allowsLinkPreview={false}
        contentInsetAdjustmentBehavior="never"
        scrollEnabled={false}
        javaScriptEnabled
        injectedJavaScript={HEIGHT_REPORT}
        onMessage={(event: { nativeEvent: { data: string } }) => {
          const next = Number(event.nativeEvent.data);
          if (Number.isFinite(next) && next > 0) setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, next)));
        }}
        onShouldStartLoadWithRequest={(request) =>
          request.url === PAGE_ADDRESS || request.url.startsWith(`${PAGE_ADDRESS}#`)
        }
        accessibilityLabel={label}
        style={{ flex: 1, backgroundColor: "transparent" }}
      />
    </View>
  );
}
