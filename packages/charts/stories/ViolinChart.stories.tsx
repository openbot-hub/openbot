import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ChatChart } from "../src/ChatChart";
import { ChartFrame } from "./ChartFrame";
import { chartSpec, responseTimes } from "./spec-data";

const meta = {
  title: "Charts/Violin",
  component: ChatChart,
  decorators: [(Story) => <ChartFrame>{<Story />}</ChartFrame>],
  argTypes: { spec: { control: false } },
  args: { title: "Response time by region", spec: chartSpec(responseTimes) },
} satisfies Meta<typeof ChatChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Groups: Story = {};
