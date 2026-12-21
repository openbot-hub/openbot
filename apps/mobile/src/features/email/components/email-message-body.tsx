import { renderEmailDesign } from "@openbot/brand/email-designs";
import { emailContentIdKey, emailMailtoLink, emailTextSegments } from "@openbot/brand/email-html";
import {
  EMAIL_LIMITS,
  type EmailMessage,
  type EmailTemplateStyle,
  emailInlinePictureType,
} from "@openbot/contracts/ipc";
import { base64ToBytes } from "@openbot/team-client/base64";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { usePictureUri } from "@/features/email/accounts/email-pictures";
import { designPicture } from "@/features/email/accounts/email-template-preview";
import type { MobileEmailHost } from "@/features/email/api/email-host";
import { validAddresses } from "@/features/email/compose/model/compose-text";
import { keyedParagraphs } from "@/features/email/model/email-model";
import { expoGoDomOptions } from "@/shared/lib/expo-go-dom";
import { isAndroid } from "@/shared/lib/platform";
import { useText } from "@/shared/lib/text";
import { lineDirectionStyle } from "@/shared/lib/text-direction";
import { typeScale } from "@/shared/lib/type-scale";
import { Image } from "@/shared/ui/icons";
import EmailReader from "./email-reader.dom";

function openWebLink(url: string) {
  if (/^https?:\/\//iu.test(url)) void Linking.openURL(url).catch(() => undefined);
}

function PlainBody({ text }: { text: string }) {
  const accent = String(useThemeColor("accent"));
  return (
    <View className="gap-3">
      {keyedParagraphs(text).map((paragraph) => (
        <Typography.Paragraph
          key={paragraph.key}
          selectable
          style={[typeScale.body, lineDirectionStyle(paragraph.text)]}
        >
          {emailTextSegments(paragraph.text).map((segment) =>
            segment.kind === "text" ? (
              segment.text
            ) : (
              <Typography.Paragraph
                key={segment.start}
                accessibilityRole="link"
                onPress={() => openWebLink(segment.url)}
                style={[typeScale.body, { color: accent }]}
              >
                {segment.text}
              </Typography.Paragraph>
            ),
          )}
        </Typography.Paragraph>
      ))}
    </View>
  );
}

export interface EmailReaderAccount {
  files: boolean;
  templates: boolean;
  host: MobileEmailHost | null;
  serverId: string;
  accountId: string;
}

interface ReaderMessage extends EmailReaderAccount {
  message: EmailMessage;
}

function FormattedBody({ message, source, serverId, accountId, host, files }: ReaderMessage & { source: string }) {
  const { t } = useText();
  const muted = String(useThemeColor("muted"));
  const [size, setSize] = useState<{ height: number; remote: boolean }>();
  const [showPictures, setShowPictures] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (size || failed) return;
    const timer = setTimeout(() => setFailed(true), 10_000);
    return () => clearTimeout(timer);
  }, [size, failed]);

  if (failed) return <PlainBody text={message.text} />;

  const onLink = async (url: string) => {
    const mail = emailMailtoLink(url);
    if (!mail) return openWebLink(url);
    const to = validAddresses(mail.to).slice(0, EMAIL_LIMITS.sendRecipients).join(", ");
    const subject = mail.subject.replace(/[\r\n]/gu, " ").slice(0, EMAIL_LIMITS.subject);
    router.push({ pathname: "/email-compose", params: { serverId, accountId, mode: "new", to, subject } });
  };
  const onInline = async (contentId: string) => {
    if (!host || !files) return null;
    const part = message.inline?.find((entry) => emailContentIdKey(entry.contentId) === contentId);
    if (!part || part.size > EMAIL_LIMITS.inlinePictureBytes) return null;
    try {
      const file = await host.attachment({ accountId, ref: message.ref, part: part.part });
      if (file.base64.length > Math.ceil(EMAIL_LIMITS.inlinePictureBytes / 3) * 4) return null;
      const type = emailInlinePictureType(base64ToBytes(file.base64));
      return type ? `data:${type};base64,${file.base64}` : null;
    } catch {
      return null;
    }
  };
  const fallback = () => setFailed(true);
  return (
    <>
      {size?.remote && !showPictures ? (
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-1.5 self-start rounded-full bg-control px-3 py-2"
          onPress={() => setShowPictures(true)}
        >
          <Image size={16} color={muted} />
          <Typography.Paragraph className="font-medium text-muted" style={typeScale.caption}>
            {t("mobile.email.thread.showPictures")}
          </Typography.Paragraph>
        </Pressable>
      ) : null}
      <View className="justify-center overflow-hidden rounded-xl" style={{ height: size?.height ?? 80 }}>
        <EmailReader
          source={source}
          title={t("mobile.email.thread.content")}
          showPictures={showPictures}
          onLink={onLink}
          onInline={onInline}
          onSize={async (height, remote) => {
            if (!Number.isFinite(height) || height < 0 || (height === 0 && (!remote || showPictures)))
              return fallback();
            setSize({ height: Math.max(1, height), remote });
          }}
          dom={{
            ...expoGoDomOptions,
            useExpoDOMWebView: false,
            style: { flex: 1, opacity: size ? 1 : 0 },
            containerStyle: { flex: 1 },
            scrollEnabled: false,
            contentInsetAdjustmentBehavior: "never",
            incognito: !isAndroid,
            thirdPartyCookiesEnabled: false,
            domStorageEnabled: false,
            allowsLinkPreview: false,
            dataDetectorTypes: "none",
            onShouldStartLoadWithRequest: ({ url, isTopFrame }) =>
              url === "about:blank" ||
              url === "about:srcdoc" ||
              (isTopFrame && (url.startsWith("file://") || (__DEV__ && url.includes("/_expo/@dom/")))),
            onError: fallback,
            onRenderProcessGone: fallback,
            onContentProcessDidTerminate: fallback,
          }}
        />
        {!size ? (
          <View className="absolute self-center">
            <Spinner size="sm" />
          </View>
        ) : null}
      </View>
    </>
  );
}

function TemplateBody({ template, ...reader }: ReaderMessage & { template: EmailTemplateStyle }) {
  const { message, serverId, host } = reader;
  const logo = usePictureUri(serverId, reader.templates ? host : null, template.logo);
  const picture = usePictureUri(serverId, reader.templates ? host : null, template.picture);
  const source = useMemo(
    () =>
      renderEmailDesign({
        design: template.design,
        color: template.color,
        subject: message.subject,
        text: message.text,
        logo: designPicture(template.logo, logo),
        picture: designPicture(template.picture, picture),
      }).html,
    [template, message.subject, message.text, logo, picture],
  );
  return <FormattedBody {...reader} source={source} />;
}

export const EmailMessageBody = memo(function EmailMessageBody(reader: ReaderMessage) {
  const { message } = reader;
  if (message.html) return <FormattedBody {...reader} source={message.html} />;
  if (message.template) return <TemplateBody {...reader} template={message.template} />;
  return <PlainBody text={message.text} />;
});
