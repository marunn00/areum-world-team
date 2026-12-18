import { expect, it } from "vitest";
import { parseRecords, summarizeRecords } from "../awData";
import { computeGraduation } from "../graduation";

const pet = { name: "생수병", cat: "pet" };
const paper = { name: "신문", cat: "paper" };

it("중복 기록은 빼고 한 기록 안의 같은 품목은 각각 세요", () => {
  const first = { id: "1", items: [pet, pet, pet, pet, paper] };
  const aw = summarizeRecords(parseRecords(JSON.stringify([first, first])));
  expect(computeGraduation(aw)).toEqual({
    progress: [{ category: "pet", count: 4 }, { category: "paper", count: 1 }],
    graduated: [],
  });
});

it("다섯 개부터 종류별로 한 명씩만 졸업해요", () => {
  const aw = summarizeRecords(parseRecords(JSON.stringify([
    { id: "1", items: [pet, pet, pet, pet, paper] },
    { id: "2", items: [pet, ...Array(9).fill(paper)] },
  ])));
  expect(computeGraduation(aw).graduated).toEqual([
    { category: "pet", count: 5 },
    { category: "paper", count: 10 },
  ]);
  expect(computeGraduation({ ...aw, isDemo: true })).toEqual({ progress: [], graduated: [] });
});

it("빈 기록에는 진행 중이거나 졸업한 도우미가 없어요", () => {
  expect(computeGraduation(summarizeRecords([]))).toEqual({ progress: [], graduated: [] });
});
