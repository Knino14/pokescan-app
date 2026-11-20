import { describe, expect, it } from "vitest";
import {
  matchArchetypesLocally,
  parseArchetypeResults,
  parseDecklist,
  parseLimitlessDate,
  parseMetaTable,
  parsePlayerResults,
  listTotal,
} from "./limitless";

const META = `<table class="data-table striped">
<tr><th>#</th><th></th><th>Deck</th><th>Points</th><th>Share</th></tr>
<tr><td>1</td><td><img class="pokemon" src="x" alt="dragapult"></td><td><a href="/decks/284">Dragapult <span class="annotation">ex</span></a></td><td>8802</td><td>36.51%</td></tr>
<tr><td>7</td><td><img class="pokemon" src="x" alt="dhelmise"><img class="pokemon" src="x" alt="banette"></td><td><a href="/decks/374">Dhelmise <span class="annotation">Hide n&#039; Sneak</span></a></td><td>830</td><td>3.44%</td></tr>
</table>`;

const ARCHETYPE = `<table class="data-table striped">
<tr><th></th><th>Place</th><th>Variant</th><th>Player</th><th>List</th></tr>
<tr><th class="sub-heading" colspan=5><a href="/tournaments/585">14th November 2026 - Special Event Buenos Aires</a></th></tr>
<tr><td><img class="format"></td><td>1st</td><td><img class="pokemon"></td><td><a href="/players/2628">Calvin Connor</a></td><td> <a href="/decks/list/29678"><i></i></a> </td></tr>
</table>`;

const PLAYER = `<table class="data-table striped">
<tr><th>Date</th><th>Tournament</th><th>Place</th><th>Deck</th><th>List</th></tr>
<tr><td>10 Oct 26</td><td><a href="/tournaments/581">Regional Louisville, KY</a></td><td>19th</td><td><a href="/decks/350?variant=2"><span></span></a></td><td> <a href="/decks/list/29493"><i></i></a> </td></tr>
</table>`;

const LIST = `<div class="decklist" data-id="1" data-title="Dragapult" data-lang="en"  data-label="Demi Eaton, Regional Frankfurt" >
<div class="decklist-card" data-id="9249" data-set="TWM" data-number="128" data-lang="en" data-type="pokemon" data-name="Dreepy" data-image="https://cdn/TWM_128_R_EN_XS.png"><a class="card-link" href="/cards/TWM/128"><span class="card-count">4</span><span class="card-name">Dreepy</span></a></div>
<div class="decklist-card" data-id="5386" data-set="MEG" data-number="114" data-lang="en" data-type="trainer" data-name="Boss&#039;s Orders" data-image="https://cdn/MEG_114_R_EN_XS.png"><a class="card-link" href="/cards/MEG/114"><span class="card-count">3</span></a></div>
<div class="decklist-card" data-id="2" data-set="MEE" data-number="10" data-lang="en" data-type="energy" data-name="Fire Energy" data-image="https://cdn/MEE_010_R_EN_XS.png"><a class="card-link"><span class="card-count">53</span></a></div>
</div>`;

describe("Limitless TCG parsing", () => {
  it("reads the Standard meta table with share and Pokémon", () => {
    expect(parseMetaTable(META)).toEqual([
      { id: "284", name: "Dragapult ex", share: 36.51, icons: ["dragapult"] },
      { id: "374", name: "Dhelmise Hide n' Sneak", share: 3.44, icons: ["dhelmise", "banette"] },
    ]);
  });

  it("reads archetype results with their tournament, date, player and list", () => {
    expect(parseArchetypeResults(ARCHETYPE)).toEqual([
      { listId: "29678", player: "Calvin Connor", place: "1st", tournament: "Special Event Buenos Aires", date: "2026-11-14" },
    ]);
  });

  it("reads a player's results with the archetype id", () => {
    const [r] = parsePlayerResults(PLAYER);
    expect(r).toMatchObject({ listId: "29493", date: "2026-10-10", tournament: "Regional Louisville, KY", place: "19th", deckId: "350" });
  });

  it("reads every card of a decklist with quantity, category and print", () => {
    const list = parseDecklist(LIST)!;
    expect(list.title).toBe("Dragapult");
    expect(list.cards[1]).toMatchObject({ name: "Boss's Orders", qty: 3, category: "Trainer", setCode: "MEG", number: "114" });
    expect(listTotal(list.cards)).toBe(60);
  });

  it("understands both date formats", () => {
    expect(parseLimitlessDate("14th November 2026")).toBe("2026-11-14");
    expect(parseLimitlessDate("4 Oct 26")).toBe("2026-10-04");
    expect(parseLimitlessDate("soon")).toBeNull();
  });

  it("falls back to name matching when the AI is unavailable", () => {
    const meta = parseMetaTable(META);
    expect(matchArchetypesLocally("Dragapult ex", meta).map((a) => a.id)).toEqual(["284"]);
    expect(matchArchetypesLocally("hide and seek", meta).map((a) => a.id)).toEqual(["374"]);
  });
});
