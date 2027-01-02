import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ChatChart } from "../src/ChatChart";
import { ChartFrame } from "./ChartFrame";
import { chartSpec, revenueInEurope, usersByCountry, usersOnGlobe } from "./spec-data";

const meta = {
  title: "Charts/World map",
  component: ChatChart,
  decorators: [(Story) => <ChartFrame>{<Story />}</ChartFrame>],
  argTypes: { spec: { control: false } },
  args: { title: "Users by country", spec: chartSpec(usersByCountry) },
} satisfies Meta<typeof ChatChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const World: Story = {};

export const Europe: Story = { args: { title: "Revenue in Europe", spec: chartSpec(revenueInEurope) } };

export const Globe: Story = { args: { spec: chartSpec(usersOnGlobe) } };
