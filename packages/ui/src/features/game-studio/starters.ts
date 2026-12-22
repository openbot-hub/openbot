export const STARTERS = [
  { scene: "sky", name: "app.gameStudio.fox", idea: "app.gameStudio.foxIdea" },
  { scene: "road", name: "app.gameStudio.race", idea: "app.gameStudio.raceIdea" },
  { scene: "space", name: "app.gameStudio.rocket", idea: "app.gameStudio.rocketIdea" },
  { scene: "farm", name: "app.gameStudio.farm", idea: "app.gameStudio.farmIdea" },
] as const;

export const EXAMPLE_IDEAS = [
  "app.gameStudio.tryPizza",
  "app.gameStudio.tryBurger",
  "app.gameStudio.tryGhost",
] as const;

export const UNFINISHED_IDEA = "app.gameStudio.ideaKeepGoing";

export const CHANGE_IDEAS = [
  "app.gameStudio.ideaLevel",
  "app.gameStudio.ideaSound",
  "app.gameStudio.ideaEasier",
  "app.gameStudio.ideaColor",
] as const;
