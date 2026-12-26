### Fixed

- A server takes update requests again after OpenBot restarts. Before, a program that ran on after
  the restart could make the server ignore each request from Server Settings > Updates. Each try then
  ended after 2 minutes with "The update download stopped". A server that has this problem now gets the
  fix after one restart of the computer it runs on.
