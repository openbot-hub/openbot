import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { TreemapChart } from "../src/TreemapChart";
import { ChartFrame } from "./ChartFrame";
import { costsByTeam, visitsBySite } from "./radial-data";

const meta = {
  title: "Charts/Treemap",
  component: TreemapChart,
  decorators: [(Story) => <ChartFrame>{<Story />}</ChartFrame>],
  argTypes: {
    rows: { control: false },
    formatValue: { control: false },
  },
  args: {
    title: "Costs by team",
    rows: costsByTeam,
    labelHeader: "Where",
    valueLabel: "Cost",
    height: 360,
  },
} satisfies Meta<typeof TreemapChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Groups: Story = {};

export const OneLevel: Story = {
  args: { title: "Visits by site", rows: visitsBySite, labelHeader: "Site", valueLabel: "Visits" },
};
