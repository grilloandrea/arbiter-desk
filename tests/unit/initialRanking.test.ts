import { describe, expect, it } from 'vitest'
import { rankPlayers, rankTeams } from '../../src/core/pairing/initialRanking'
import type { PlayerSeed, TeamSeed } from '../../src/core/types'

function player(overrides: Partial<PlayerSeed> & Pick<PlayerSeed, 'id'>): PlayerSeed {
  return {
    firstName: 'Nome',
    lastName: 'Cognome',
    eloFide: 0,
    eloFsi: 0,
    titleCategory: 'NC',
    ...overrides
  }
}

describe('initial player ranking', () => {
  it('uses FIDE Elo and falls back to FSI Elo', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'fide-2000', eloFide: 2000, eloFsi: 2100 }),
        player({ id: 'fsi-2050', eloFsi: 2050 }),
        player({ id: 'fide-2100', eloFide: 2100 })
      ],
      'FIDE_FSI'
    )

    expect(ranked.map((entry) => entry.id)).toEqual([
      'fide-2100',
      'fsi-2050',
      'fide-2000'
    ])
    expect(ranked.map((entry) => entry.tpn)).toEqual([1, 2, 3])
  })

  it('uses FSI Elo first and falls back to FIDE Elo', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'fide-only-2200', eloFide: 2200 }),
        player({ id: 'fsi-2100', eloFide: 2000, eloFsi: 2100 }),
        player({ id: 'fsi-2050', eloFsi: 2050 })
      ],
      'FSI_FIDE'
    )

    expect(ranked.map((entry) => entry.id)).toEqual([
      'fide-only-2200',
      'fsi-2100',
      'fsi-2050'
    ])
  })

  it('puts all FIDE-rated players before FSI-only and unrated players', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'fsi-2500', eloFsi: 2500 }),
        player({ id: 'fide-1000', eloFide: 1000 }),
        player({ id: 'unrated', titleCategory: 'GM' })
      ],
      'FIDE_FIRST'
    )

    expect(ranked.map((entry) => entry.id)).toEqual([
      'fide-1000',
      'fsi-2500',
      'unrated'
    ])
  })

  it('breaks equal ratings by title and then normalized name', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'nc', lastName: 'Zeta', eloFide: 1800, titleCategory: 'NC' }),
        player({ id: 'im', lastName: 'Álvarez', eloFide: 1800, titleCategory: 'IM' }),
        player({ id: 'cn', lastName: 'Bianchi', eloFide: 1800, titleCategory: 'CN' })
      ],
      'FIDE_FSI'
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['im', 'cn', 'nc'])
  })

  it('sorts accented names deterministically', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'z', lastName: 'Zanetti' }),
        player({ id: 'a', lastName: 'Àlvarez' }),
        player({ id: 'b', lastName: 'Bianchi' })
      ],
      'FIDE_FSI'
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['a', 'b', 'z'])
  })

  it('preserves manual order', () => {
    const ranked = rankPlayers(
      [
        player({ id: 'third', eloFide: 2500 }),
        player({ id: 'first' }),
        player({ id: 'second', eloFide: 1000 })
      ],
      'MANUAL'
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['third', 'first', 'second'])
  })

  it('shuffles deterministically with a saved seed', () => {
    const players = Array.from({ length: 12 }, (_value, index) =>
      player({ id: `p${index + 1}` })
    )

    const first = rankPlayers(players, 'RANDOM', 'club-lampo-2026')
    const second = rankPlayers(players, 'RANDOM', 'club-lampo-2026')
    const different = rankPlayers(players, 'RANDOM', 'another-seed')

    expect(first).toEqual(second)
    expect(different.map((entry) => entry.id)).not.toEqual(
      first.map((entry) => entry.id)
    )
    expect(first.map((entry) => entry.tpn)).toEqual(
      Array.from({ length: 12 }, (_value, index) => index + 1)
    )
  })

  it('validates duplicates, ratings and random seed', () => {
    expect(() =>
      rankPlayers([player({ id: 'same' }), player({ id: 'same' })], 'FIDE_FSI')
    ).toThrow(/duplicate/i)

    expect(() =>
      rankPlayers([player({ id: 'bad', eloFide: -1 })], 'FIDE_FSI')
    ).toThrow(/non-negative/i)

    expect(() => rankPlayers([player({ id: 'one' })], 'RANDOM')).toThrow(/seed/i)
  })
})

describe('initial team ranking', () => {
  const team = (overrides: Partial<TeamSeed> & Pick<TeamSeed, 'id'>): TeamSeed => ({
    name: 'Squadra',
    averageElo: 0,
    ...overrides
  })

  it('sorts by average Elo descending and assigns TPNs', () => {
    const ranked = rankTeams(
      [
        team({ id: 'low', name: 'Low', averageElo: 1500 }),
        team({ id: 'high', name: 'High', averageElo: 1900 }),
        team({ id: 'mid', name: 'Mid', averageElo: 1700 })
      ],
      'FIDE_FSI'
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['high', 'mid', 'low'])
    expect(ranked.map((entry) => entry.tpn)).toEqual([1, 2, 3])
  })

  it('supports manual and seeded random team order', () => {
    const teams = [
      team({ id: 'a', name: 'A', averageElo: 1900 }),
      team({ id: 'b', name: 'B', averageElo: 1800 }),
      team({ id: 'c', name: 'C', averageElo: 1700 })
    ]

    expect(rankTeams(teams, 'MANUAL').map((entry) => entry.id)).toEqual(['a', 'b', 'c'])

    const randomFirst = rankTeams(teams, 'RANDOM', 'seed').map((entry) => entry.id)
    const randomSecond = rankTeams(teams, 'RANDOM', 'seed').map((entry) => entry.id)

    expect(randomFirst).toEqual(randomSecond)
  })

  it('accepts fractional average Elo values', () => {
    const ranked = rankTeams(
      [
        team({ id: 'fractional', name: 'Fractional', averageElo: 1800.5 }),
        team({ id: 'integer', name: 'Integer', averageElo: 1800 })
      ],
      'FIDE_FSI'
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['fractional', 'integer'])
  })
})
