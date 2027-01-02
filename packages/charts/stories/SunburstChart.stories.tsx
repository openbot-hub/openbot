import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ChatChart } from "../src/ChatChart";
import { ChartFrame } from "./ChartFrame";
import { chartSpec, costsByPart } from "./spec-data";

const meta = {
  title: "Charts/Sunburst",
  component: ChatChart,
  decorators: [(Story) => <ChartFrame>{<Story />}</ChartFrame>],
  argTypes: { spec: { control: false } },
  args: { title: "Where the money goes", spec: chartSpec(costsByPart) },
} satisfies Meta<typeof ChatChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Levels: Story = {};
