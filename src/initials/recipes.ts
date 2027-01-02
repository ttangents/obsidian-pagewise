import type { InitialParams } from "../../vendor/initialis/params.js";

const PRINT: InitialParams = { speckle: 0, dirt: 0, bleed: 0, misreg: 0, grain: 0.2, mottle: 0.03 };
const LINES: InitialParams = { ...PRINT, lFill: "A", fField: "paper", fRuleColor: "A", fRules: 1, rough: 0.25, edge: 0.15 };
const CUT_OUT: InitialParams = { ...PRINT, lFill: "paper", fField: "A", fRules: 0, oFill: "paper", rough: 0.4, edge: 0.25, edgeScale: 5 };
const GROWTH: InitialParams = { orn: "grow", oSeeds: "gaps", oThin: 0.1, oTaper: 0.15, oBerries: 0, oDots: 1, oDepth: 1 };
const BARE: InitialParams = { ...PRINT, frame: "rect", fField: "paper" };

const VINE: InitialParams = {
  ...LINES, ...GROWTH, size: 0.68, frame: "rounded", fMargin: 22, fW1: 12, letterGap: 26, oSeedCount: 5, oDensity: 0.5, oMargin: 19, oStemW: 7,
  oCurl: 0.8, oTurns: 1, oBranch: 0.35, oLeaf: "ovate", oLeafSize: 1.15, oLeafW: 0.7, oFlower: "rosette", oFlowerChance: 0.15, oFlowerSize: 0.9,
  oTerminal: "curl", oFill: "B", oDetail: "vein", oDetailW: 8, oDetailColor: "A", oBerrySize: 1.2,
};
const VINE_WITH_ROSETTES: InitialParams = {
  ...VINE, fW1: 14, fCorner: "rosettes", fCornerSize: 66, oSym: "mirror", oSeedCount: 2, oDensity: 0.4, oMargin: 20, oCurl: 0.75, oTurns: 0.9,
  oBranch: 0.3, oLeafEvery: 0.6, oFlowerChance: 0.3, oDetail: "none",
};
const MEADOW: InitialParams = {
  ...CUT_OUT, ...GROWTH, size: 0.84, frame: "rounded", fMargin: 22, letterGap: 20, oSeedCount: 4, oDensity: 0.6, oMargin: 13, oStemW: 7,
  oCurl: 0.8, oTurns: 1, oBranch: 0.4, oLeaf: "ovate", oLeafSize: 1.35, oLeafEvery: 0.6, oLeafW: 0.6, oFlower: "star", oFlowerChance: 0.2,
  oFlowerSize: 1.1, oPetals: 5, oDots: 0.5, oTerminal: "curl", oDetail: "vein", oDetailW: 5,
};
const SCALLOP: InitialParams = {
  ...CUT_OUT, ...GROWTH, size: 0.82, frame: "scallop", fMargin: 18, letterGap: 18, oSym: "mirror", oSeedCount: 0, oDensity: 0.3, oMargin: 13,
  oStemW: 9, oCurl: 0.5, oTurns: 0.6, oBranch: 0.2, oLeaf: "ovate", oLeafSize: 1.5, oLeafEvery: 0.7, oLeafW: 0.5, oFlower: "star",
  oFlowerChance: 0.5, oFlowerSize: 1.3, oPetals: 5, oTerminal: "flower", oDetail: "vein", oDetailW: 7, oBerrySize: 1.3,
};
const ROSE: InitialParams = {
  ...CUT_OUT, ...GROWTH, size: 0.82, frame: "rect", fMargin: 26, letterGap: 22, oSym: "mirror", oSeedCount: 2, oDensity: 0.35, oMargin: 17,
  oStemW: 9, oCurl: 0.7, oTurns: 0.8, oBranch: 0.3, oLeaf: "heart", oLeafSize: 1.5, oLeafEvery: 0.6, oLeafW: 1, oFlower: "star",
  oFlowerChance: 0.2, oFlowerSize: 1.1, oPetals: 5, oTerminal: "curl", oDetail: "none", oBerrySize: 1.3,
};
const OLIVE: InitialParams = {
  ...BARE, ...GROWTH, rough: 0.2, size: 0.88, embolden: 4, lFill: "B", lFil: "scroll", lFilScale: 1.7, lFilInset: 9, lFilColor: "paper",
  fMargin: 24, fRules: 1, fW1: 9, fRuleColor: "A", letterGap: 20, oSym: "mirror", oSeedCount: 1, oDensity: 0.15, oMargin: 14, oStemW: 8,
  oLeaf: "ovate", oLeafSize: 2.2, oLeafW: 0.5, oFlower: "none", oDots: 0, oFill: "paper", oStroke: "B", oStrokeW: 6, oDetail: "vein",
  oDetailW: 5, oDetailColor: "B", tKind: "cells", tCell: "outline", tScale: 30, tSize: 6.5, tGap: 6, tColor: "A",
};
const HALFTONE: InitialParams = {
  ...BARE, rough: 0.15, edge: 0.1, size: 0.78, embolden: 6, lFill: "pattern", lPattern: "halftone", lPatScale: 24, lPatW: 2, lPatColor: "A",
  lPatBg: "none", lOutline: 9, lOutlineColor: "A", frame: "rounded", fMargin: 22, fRules: 1, fW1: 9, fRuleColor: "B", letterGap: 20,
  orn: "none", tKind: "stipple", tScale: 13, tSize: 4.5, tGap: 6, tColor: "B",
};

export const RECIPES: readonly InitialParams[] = [VINE, VINE_WITH_ROSETTES, MEADOW, SCALLOP, ROSE, OLIVE, HALFTONE];
