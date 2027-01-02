import { type ChatChartSpec, parseChatChart } from "@openbot/contracts/chat-chart";

export function chartSpec(source: string): ChatChartSpec {
  const spec = parseChatChart(source);
  if (!spec) throw new Error("The chart text is not correct.");
  return spec;
}

export const usersByCountry = `type: bar
variant: map
title: Users by country
Country, Users
United States, 48200
Germany, 21400
United Kingdom, 18900
India, 17600
Poland, 15200
Brazil, 12800
France, 11900
Japan, 9800
Canada, 9100
Spain, 7600
Australia, 6900
Italy, 6400
Netherlands, 5800
Mexico, 5100
Sweden, 4200
South Korea, 3900
Turkey, 3600
Indonesia, 3400
Ukraine, 3100
South Africa, 2700
Argentina, 2500
Nigeria, 2100
Singapore, 1900
Norway, 1700
Egypt, 1400
Vietnam, 1300
Chile, 1100
Kenya, 900
Saudi Arabia, 800
New Zealand, 760
Atlantis, 12`;

export const usersOnGlobe = usersByCountry.replace("variant: map", "variant: globe");

export const revenueInEurope = `type: bar
variant: map
title: Revenue in Europe
unit: EUR
Country, Revenue
Germany, 184000
France, 142000
United Kingdom, 139000
Poland, 98000
Spain, 91000
Italy, 86000
Netherlands, 74000
Sweden, 52000
Belgium, 41000
Austria, 38000
Czechia, 31000
Portugal, 27000
Denmark, 26000
Norway, 24000
Finland, 19000
Ireland, 18000
Romania, 14000
Greece, 12000
Malta, 3000
Luxembourg, 5000`;

export const costsByPart = `type: pie
variant: sunburst
title: Where the money goes
unit: $
Part, Cost
Engineering / Salaries / Backend, 42000
Engineering / Salaries / Frontend, 31000
Engineering / Salaries / Mobile, 18000
Engineering / Cloud / Servers, 16000
Engineering / Cloud / Storage, 7000
Engineering / Cloud / Network, 4000
Engineering / Tools, 6000
Marketing / Ads / Search, 21000
Marketing / Ads / Social, 15000
Marketing / Events, 12000
Marketing / Content / Video, 8000
Marketing / Content / Articles, 5000
Operations / Support, 17000
Operations / Office, 11000
Operations / Legal, 6000
Sales / Team, 24000
Sales / Travel, 7000
Sales / Partners, 5000`;

function spread(seed: number, center: number, width: number, tail: number): number {
  const first = (seed * 0.754877666 + 0.13) % 1;
  const second = (seed * 0.569840291 + 0.37) % 1;
  const normal = Math.sqrt(-2 * Math.log(first || 0.001)) * Math.cos(2 * Math.PI * second);
  return Math.round(Math.max(20, center + width * normal + (normal > 0.9 ? tail * (normal - 0.9) : 0)));
}

const responseRows = Array.from({ length: 140 }, (_, index) => {
  const sample = index + 1;
  return [
    sample,
    spread(sample, 240, 46, 90),
    spread(sample + 400, 330, 78, 60),
    sample % 5 < 2 ? spread(sample + 800, 520, 42, 20) : spread(sample + 800, 210, 34, 10),
    spread(sample + 1200, 180, 28, 220),
  ].join(", ");
});

export const responseTimes = `type: line
variant: violin
title: Response time by region
unit: ms
Request, Frankfurt, Virginia, Singapore, São Paulo
${responseRows.join("\n")}`;

export const liveVisitors = `type: line
variant: live
title: Visitors now
Time, Visitors
${Array.from({ length: 36 }, (_, index) => {
  const value = Math.round(420 + 70 * Math.sin(index / 4) + 30 * Math.sin(index * 1.7) + index * 3);
  return `10:${String(index).padStart(2, "0")}, ${value}`;
}).join("\n")}`;

export const liveQueues = `type: line
variant: live
title: Open requests
Time, Chat, Email
${Array.from({ length: 30 }, (_, index) => {
  const chat = Math.round(64 + 18 * Math.sin(index / 3) + 6 * Math.sin(index * 2.1));
  const email = Math.round(31 + 9 * Math.cos(index / 4) + 4 * Math.sin(index * 1.3));
  return `10:${String(index).padStart(2, "0")}, ${chat}, ${email}`;
}).join("\n")}`;
