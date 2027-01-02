import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { CUSTOM_PROVIDER_LIMITS } from "@openbot/contracts/ipc";
import { useText } from "../../text";
import { type CustomHeaderDraft, keepsHeaderValue } from "./custom-provider-form";
import { type RepeatableColumn, RepeatableRows } from "./RepeatableRows";

const HEADER_NAME_PLACEHOLDER = "Header-Name";

export function HeaderRows(props: {
  headers: readonly CustomHeaderDraft[];
  limit: number;
  busy: boolean;
  rowError: (index: number) => string | undefined;
  onChange: (change: (headers: CustomHeaderDraft[]) => void) => void;
}) {
  const { t } = useText();
  const column = (
    field: "name" | "value",
  ): Pick<RepeatableColumn<CustomHeaderDraft>, "identifier" | "read" | "write"> => ({
    identifier: true,
    read: (row) => row[field],
    write: (index, value) =>
      props.onChange((headers) => {
        const header = headers[index];
        if (header) header[field] = value;
      }),
  });
  const columns: readonly RepeatableColumn<CustomHeaderDraft>[] = [
    {
      ...column("name"),
      label: (number) => t("customProvider.header.name", { number }),
      placeholder: () => HEADER_NAME_PLACEHOLDER,
      maxlength: INPUT_LIMITS.identifier,
    },
    {
      ...column("value"),
      label: (number) => t("customProvider.header.value", { number }),
      placeholder: (row) =>
        keepsHeaderValue(row)
          ? t("customProvider.header.keptPlaceholder")
          : t("customProvider.header.valuePlaceholder"),
      maxlength: CUSTOM_PROVIDER_LIMITS.apiKey,
    },
  ];
  return (
    <RepeatableRows
      label={t("customProvider.headers")}
      removeLabel={(number) => t("customProvider.header.remove", { number })}
      addLabel={t("customProvider.header.add")}
      columns={columns}
      rows={props.headers}
      limit={props.limit}
      busy={props.busy}
      rowError={props.rowError}
      onAdd={() => props.onChange((headers) => headers.push({ name: "", value: "" }))}
      onRemove={(index) => props.onChange((headers) => headers.splice(index, 1))}
    />
  );
}
