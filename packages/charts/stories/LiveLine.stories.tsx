import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ChatChart } from "../src/ChatChart";
import { ChartFrame } from "./ChartFrame";
import { chartSpec, liveQueues, liveVisitors } from "./spec-data";

const meta = {
  title: "Charts/Live line",
  component: ChatChart,
  decorators: [(Story) => <ChartFrame>{<Story />}</ChartFrame>],
  argTypes: { spec: { control: false } },
  args: { title: "Visitors now", spec: chartSpec(liveVisitors) },
} satisfies Meta<typeof ChatChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneSeries: Story = {};

export const TwoSeries: Story = { args: { title: "Open requests", spec: chartSpec(liveQueues) } };
