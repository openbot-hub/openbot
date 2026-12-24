import type { Tokens } from "marked";
import { ScrollEdges } from "../../components/ScrollEdges";
import { useText } from "../../text";
import { type MarkdownTableProps, TableRows } from "./DataTable";

export function ComparisonTable(props: MarkdownTableProps) {
  const { t } = useText();
  const renderCell = (cell: Tokens.TableCell, column: number) =>
    cell.header || column === 0 ? (
      props.renderCell(cell)
    ) : (
      <span class={cell.text === "✓" ? "message-comparison-table-yes" : "message-comparison-table-no"}>
        {cell.text}
      </span>
    );
  return (
    <ScrollEdges
      axis="x"
      class="message-table-frame"
      viewClass="message-data-table-scroll message-comparison-table-scroll"
      label={t("chat.table.comparison")}
    >
      <table
        class="message-data-table message-comparison-table"
        style={`--message-data-table-columns: ${props.table.header.length}`}
        dir={props.direction}
      >
        <TableRows table={props.table} renderCell={renderCell} cellDirection={props.cellDirection} />
      </table>
    </ScrollEdges>
  );
}
