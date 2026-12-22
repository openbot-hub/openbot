### Fixed

- A wide search now ends when new sources add nothing. When you asked an agent to search "all sources", the automatic finish check could always name one more site, so the agent kept searching and answering again, up to 30 times. Now the request ends with the agent's answer when it checked several sources and the last ones gave nothing new. A site that your request names, or a number of results that is not reached, is still checked.
