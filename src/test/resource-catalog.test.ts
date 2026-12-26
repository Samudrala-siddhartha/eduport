import { describe, expect, it } from "vitest";

import { RESOURCE_CATALOG } from "@/lib/catalog";

const expectedDestinations = [
  ["res-mdn", "https://developer.mozilla.org/en-US/docs/Web"],
  ["res-fcc", "https://www.freecodecamp.org/learn/"],
  ["res-cs50", "https://cs50.harvard.edu/x/"],
  ["res-sqlzoo", "https://sqlzoo.net/wiki/SQL_Tutorial"],
  ["res-kaggle", "https://www.kaggle.com/learn"],
  ["res-odin", "https://www.theodinproject.com/"],
  ["res-gitbook", "https://git-scm.com/book/en/v2"],
  ["res-dsa-leetcode", "https://leetcode.com/studyplan/"],
  ["res-linux-journey", "https://linuxjourney.com/"],
  ["res-docker-getting-started", "https://docs.docker.com/get-started/"],
  ["res-statistics-openintro", "https://www.openintro.org/book/os/"],
  ["res-ts-handbook", "https://www.typescriptlang.org/docs/"],
  ["res-roadmap-sh", "https://roadmap.sh/"],
  ["res-exercism", "https://exercism.org/"],
  ["res-nptel", "https://nptel.ac.in/"],
  ["res-swayam", "https://swayam.gov.in/"],
  ["res-microsoft-learn", "https://learn.microsoft.com/en-us/training/"],
  ["res-google-cloud-skills", "https://www.cloudskillsboost.google/"],
  ["res-aws-skill-builder", "https://skillbuilder.aws/"],
] as const;

describe("Resource catalogue destinations", () => {
  it("contains the 19 resources requested", () => {
    expect(RESOURCE_CATALOG).toHaveLength(19);
  });

  it.each(expectedDestinations)("$0 opens its supplied destination", (id, url) => {
    expect(RESOURCE_CATALOG.find((resource) => resource.id === id)?.url).toBe(url);
  });
});
