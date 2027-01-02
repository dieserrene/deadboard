# Dump-Spalten: verfügbar vs. aktiv

Quelle: `match_player` aus `https://data.deadlock-api.com/v2/manifest.json` (166 Spalten). Aktiv geladen werden 35 Spalten laut `MATCH_COLUMNS` in `.env.example`.

| # | Spalte | Typ | Aktiv | Kommentar |
|---:|---|---|:---:|---|
| 1 | `match_id` | `UInt64` | ✓ |  |
| 2 | `start_time` | `DateTime` | ✓ |  |
| 3 | `duration_s` | `UInt32` | ✓ |  |
| 4 | `match_mode` | `Enum8('Invalid' = 0, 'Unranked' = 1, 'PrivateLobby' = 2, 'CoopBot' = 3, 'Ranked' = 4, 'ServerTest' = 5, 'Tutorial' = 6, 'HeroLabs' = 7, 'NewPlayerPlacement' = 8, 'DevMM1' = 9)` | ✓ |  |
| 5 | `game_mode` | `Enum8('Invalid' = 0, 'Normal' = 1, 'OneVsOneTest' = 2, 'Sandbox' = 3, 'StreetBrawl' = 4, 'ExploreNYC' = 5, 'Internal' = 6, 'Internal02' = 7)` | ✓ |  |
| 6 | `average_badge_team0` | `Nullable(UInt32)` | ✓ | Average rank badge of team 0 as reported by Valve. Badge = tier * 10 + subrank; tiers (badge / 10): 0 Obscurus, 1 Initiate, 2 Seeker, 3 Acolyte, 4 Sentinel, 5 Mystic, 6 Ritualis... |
| 7 | `average_badge_team1` | `Nullable(UInt32)` | ✓ | Average rank badge of team 1 as reported by Valve. Badge = tier * 10 + subrank; tiers (badge / 10): 0 Obscurus, 1 Initiate, 2 Seeker, 3 Acolyte, 4 Sentinel, 5 Mystic, 6 Ritualis... |
| 8 | `winning_team` | `Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16)` | ✓ |  |
| 9 | `match_outcome` | `Enum8('TeamWin' = 0, 'Error' = 1, 'Draw' = 2)` |  |  |
| 10 | `bot_difficulty` | `Enum8('None' = 0, 'Easy' = 1, 'Medium' = 2, 'Hard' = 3, 'Nightmare' = 4, 'Guided' = 5)` |  |  |
| 11 | `objectives_mask_team0` | `UInt16` |  |  |
| 12 | `objectives_mask_team1` | `UInt16` |  |  |
| 13 | `is_high_skill_range_parties` | `Nullable(Bool)` |  |  |
| 14 | `low_pri_pool` | `Nullable(Bool)` |  |  |
| 15 | `new_player_pool` | `Nullable(Bool)` |  |  |
| 16 | `not_scored` | `Nullable(Bool)` |  |  |
| 17 | `game_mode_version` | `Nullable(UInt32)` |  |  |
| 18 | `objectives.destroyed_time_s` | `Array(UInt32)` |  |  |
| 19 | `objectives.creep_damage` | `Array(UInt32)` |  |  |
| 20 | `objectives.creep_damage_mitigated` | `Array(UInt32)` |  |  |
| 21 | `objectives.player_damage` | `Array(UInt32)` |  |  |
| 22 | `objectives.player_damage_mitigated` | `Array(UInt32)` |  |  |
| 23 | `objectives.first_damage_time_s` | `Array(UInt32)` |  |  |
| 24 | `objectives.team_objective` | `Array(Enum8('Core' = 0, 'Tier1Lane1' = 1, 'Tier1Lane2' = 2, 'Tier1Lane3' = 3, 'Tier1Lane4' = 4, 'Tier2Lane1' = 5, 'Tier2Lane2' = 6, 'Tier2Lane3' = 7, 'Tier2Lane4' = 8, 'Titan' = 9, 'TitanShieldGenerator1' = 10, 'TitanShieldGenerator2' = 11, 'BarrackBossLane1' = 12, 'BarrackBossLane2' = 13, 'BarrackBossLane3' = 14, 'BarrackBossLane4' = 15))` |  | Only Lane1, Lane3 and Lane4 occur (Lane2 is unused); these lane numbers do not match assigned_lane |
| 25 | `objectives.team` | `Array(Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16))` |  |  |
| 26 | `objectives.player_spirit_damage` | `Array(UInt32)` |  |  |
| 27 | `mid_boss.team_killed` | `Array(Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16))` |  |  |
| 28 | `mid_boss.team_claimed` | `Array(Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16))` |  |  |
| 29 | `mid_boss.destroyed_time_s` | `Array(UInt32)` |  |  |
| 30 | `street_brawl_rounds.round_duration_s` | `Array(UInt32)` |  |  |
| 31 | `street_brawl_rounds.winning_team` | `Array(Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16))` |  |  |
| 32 | `team_score` | `Array(UInt32)` |  |  |
| 33 | `match_tracked_stats` | `Map(UInt32, Int32)` |  | Always empty: Valve's match metadata has carried no match tracked stats (CMsgTrackedStat id -> value) in any stored match (checked over all match_id ranges on 2026-11-26), so th... |
| 34 | `team0_tracked_stats` | `Map(UInt32, Int32)` |  | Always empty: Valve's match metadata has carried no team 0 tracked stats (CMsgTrackedStat id -> value) in any stored match (checked over all match_id ranges on 2026-11-26), so t... |
| 35 | `team1_tracked_stats` | `Map(UInt32, Int32)` |  | Always empty: Valve's match metadata has carried no team 1 tracked stats (CMsgTrackedStat id -> value) in any stored match (checked over all match_id ranges on 2026-11-26), so t... |
| 36 | `account_id` | `UInt32` | ✓ | steam id3 |
| 37 | `player_slot` | `UInt32` | ✓ |  |
| 38 | `team` | `Enum8('Team0' = 0, 'Team1' = 1, 'Spectator' = 16)` | ✓ |  |
| 39 | `kills` | `UInt32` | ✓ |  |
| 40 | `deaths` | `UInt32` | ✓ |  |
| 41 | `assists` | `UInt32` | ✓ |  |
| 42 | `net_worth` | `UInt32` | ✓ | alias for souls |
| 43 | `hero_id` | `UInt8` | ✓ |  |
| 44 | `last_hits` | `UInt32` | ✓ |  |
| 45 | `denies` | `UInt32` | ✓ |  |
| 46 | `ability_points` | `UInt32` |  |  |
| 47 | `party` | `Nullable(UInt32)` | ✓ | `0` means solo |
| 48 | `assigned_lane` | `UInt32` |  | Lane the player was assigned: 1, 4 or 6 (rarely 0). Not the lane numbering of objectives.team_objective |
| 49 | `player_level` | `UInt32` | ✓ |  |
| 50 | `abandon_match_time_s` | `UInt32` | ✓ |  |
| 51 | `ability_stats` | `Map(Int64, Int64)` |  | Item or ability id -> the permanent bonus it built up during the match: a stack count (e.g. Glass Cannon, Trophy Collector, Bebop's Sticky Bomb) or an accumulated amount (e.g. G... |
| 52 | `type_stats` | `Tuple(slot_1 Nullable(Float32), slot_2 Nullable(Float32), slot_3 Nullable(Float32), slot_4 Nullable(Float32), slot_5 Nullable(Float32), slot_6 Nullable(Float32), slot_7 Nullable(Float32), slot_8 Nullable(Float32), slot_9 Nullable(Float32), slot_10 Nullable(Float32), slot_11 Nullable(Float32), slot_12 Nullable(Float32), slot_13 Nullable(Float32), slot_14 Nullable(Float32), slot_15 Nullable(Float32), slot_16 Nullable(Float32), slot_17 Nullable(Float32), slot_18 Nullable(Float32), slot_19 Nullable(Float32), slot_20 Nullable(Float32), slot_21 Nullable(Float32), slot_22 Nullable(Float32), slot_23 Nullable(Float32), slot_24 Nullable(Float32), slot_25 Nullable(Float32), slot_26 Nullable(Float32), slot_27 Nullable(Float32), slot_28 Nullable(Float32), slot_29 Nullable(Float32), slot_30 Nullable(Float32), slot_31 Nullable(Float32), slot_32 Nullable(Float32), slot_33 Nullable(Float32), slot_34 Nullable(Float32), slot_35 Nullable(Float32), slot_36 Nullable(Float32), slot_37 Nullable(Float32), slot_38 Nullable(Float32), slot_39 Nullable(Float32), slot_40 Nullable(Float32), slot_41 Nullable(Float32), slot_42 Nullable(Float32), slot_43 Nullable(Float32), slot_44 Nullable(Float32), slot_45 Nullable(Float32), slot_46 Nullable(Float32), slot_47 Nullable(Float32), slot_48 Nullable(Float32), slot_49 Nullable(Float32), slot_50 Nullable(Float32), slot_51 Nullable(Float32), slot_52 Nullable(Float32), slot_53 Nullable(Float32), slot_54 Nullable(Float32), slot_55 Nullable(Float32), slot_56 Nullable(Float32), slot_57 Nullable(Float32), slot_58 Nullable(Float32), slot_59 Nullable(Float32), slot_60 Nullable(Float32), slot_61 Nullable(Float32), slot_62 Nullable(Float32), slot_63 Nullable(Float32), slot_64 Nullable(Float32), slot_65 Nullable(Float32), slot_66 Nullable(Float32), slot_67 Nullable(Float32), slot_68 Nullable(Float32), slot_69 Nullable(Float32), slot_70 Nullable(Float32), slot_71 Nullable(Float32), slot_72 Nullable(Float32), slot_73 Nullable(Float32), slot_74 Nullable(Float32), slot_75 Nullable(Float32), slot_76 Nullable(Float32), slot_77 Nullable(Float32), slot_78 Nullable(Float32), slot_79 Nullable(Float32), slot_80 Nullable(Float32), slot_81 Nullable(Float32), slot_82 Nullable(Float32), slot_83 Nullable(Float32), slot_84 Nullable(Float32), slot_85 Nullable(Float32), slot_86 Nullable(Float32), slot_87 Nullable(Float32), slot_88 Nullable(Float32), slot_89 Nullable(Float32), slot_90 Nullable(Float32), slot_91 Nullable(Float32), slot_92 Nullable(Float32), slot_93 Nullable(Float32), slot_94 Nullable(Float32), slot_95 Nullable(Float32), slot_96 Nullable(Float32), slot_97 Nullable(Float32), slot_98 Nullable(Float32), slot_99 Nullable(Float32), slot_100 Nullable(Float32), slot_101 Nullable(Float32), slot_102 Nullable(Float32), slot_103 Nullable(Float32), slot_104 Nullable(Float32), slot_105 Nullable(Float32), slot_106 Nullable(Float32), slot_107 Nullable(Float32), slot_108 Nullable(Float32))` |  | CMsgMatchPlayer stats_type_stat, one field per position: slot_1 is its first value. NULL where the match has fewer values (71 in the oldest matches, 108 since match_id ~113.5M) |
| 53 | `type_stats_other` | `Array(Float32)` |  | stats_type_stat values after position 108, in order; empty unless Valve adds positions |
| 54 | `book_reward.book_id` | `Array(UInt32)` |  |  |
| 55 | `book_reward.xp_amount` | `Array(UInt32)` |  |  |
| 56 | `book_reward.starting_xp` | `Array(UInt32)` |  |  |
| 57 | `death_details.game_time_s` | `Array(UInt32)` |  |  |
| 58 | `death_details.killer_player_slot` | `Array(UInt32)` |  |  |
| 59 | `death_details.death_pos` | `Array(Tuple(Float32, Float32, Float32))` |  |  |
| 60 | `death_details.killer_pos` | `Array(Tuple(Float32, Float32, Float32))` |  |  |
| 61 | `death_details.death_duration_s` | `Array(UInt32)` |  |  |
| 62 | `items.game_time_s` | `Array(UInt32)` | ✓ |  |
| 63 | `items.item_id` | `Array(LowCardinality(UInt32))` | ✓ |  |
| 64 | `items.upgrade_id` | `Array(UInt32)` | ✓ |  |
| 65 | `items.sold_time_s` | `Array(UInt32)` | ✓ |  |
| 66 | `items.flags` | `Array(UInt32)` | ✓ | 1 when the item was consumed as a component of the upgrade bought at its sold_time_s (the upgrade lists it in component_items; checked 2026-11-26: 99.3% of flags = 1 rows match ... |
| 67 | `items.imbued_ability_id` | `Array(UInt32)` | ✓ |  |
| 68 | `items.upgrade_info` | `Array(UInt32)` |  |  |
| 69 | `stats.time_stamp_s` | `Array(UInt32)` |  | the timestamps for all stats arrays |
| 70 | `stats.net_worth` | `Array(UInt32)` |  |  |
| 71 | `stats.gold_player` | `Array(UInt32)` |  |  |
| 72 | `stats.gold_player_orbs` | `Array(UInt32)` |  |  |
| 73 | `stats.gold_lane_creep_orbs` | `Array(UInt32)` |  |  |
| 74 | `stats.gold_neutral_creep_orbs` | `Array(UInt32)` |  |  |
| 75 | `stats.gold_boss` | `Array(UInt32)` |  |  |
| 76 | `stats.gold_boss_orb` | `Array(UInt32)` |  |  |
| 77 | `stats.gold_treasure` | `Array(UInt32)` |  | gold from urns/idols |
| 78 | `stats.gold_denied` | `Array(UInt32)` |  |  |
| 79 | `stats.gold_death_loss` | `Array(UInt32)` |  |  |
| 80 | `stats.gold_lane_creep` | `Array(UInt32)` |  |  |
| 81 | `stats.gold_neutral_creep` | `Array(UInt32)` |  |  |
| 82 | `stats.kills` | `Array(UInt32)` |  |  |
| 83 | `stats.deaths` | `Array(UInt32)` |  |  |
| 84 | `stats.assists` | `Array(UInt32)` |  |  |
| 85 | `stats.creep_kills` | `Array(UInt32)` |  |  |
| 86 | `stats.neutral_kills` | `Array(UInt32)` |  |  |
| 87 | `stats.possible_creeps` | `Array(UInt32)` |  |  |
| 88 | `stats.creep_damage` | `Array(UInt32)` |  |  |
| 89 | `stats.player_damage` | `Array(UInt32)` |  |  |
| 90 | `stats.neutral_damage` | `Array(UInt32)` |  |  |
| 91 | `stats.boss_damage` | `Array(UInt32)` |  |  |
| 92 | `stats.denies` | `Array(UInt32)` |  |  |
| 93 | `stats.player_healing` | `Array(UInt32)` |  |  |
| 94 | `stats.ability_points` | `Array(UInt32)` |  |  |
| 95 | `stats.self_healing` | `Array(UInt32)` |  |  |
| 96 | `stats.player_barriering` | `Array(UInt32)` |  |  |
| 97 | `stats.teammate_healing` | `Array(UInt32)` |  |  |
| 98 | `stats.teammate_barriering` | `Array(UInt32)` |  |  |
| 99 | `stats.self_damage` | `Array(UInt32)` |  |  |
| 100 | `stats.bullet_kills` | `Array(UInt32)` |  | Hero kills by weapon damage. Kills are split by damage type, not by source: abilities that deal weapon damage (e.g. Rat King's Scrap Grenade) count here, not in stats.ability_ki... |
| 101 | `stats.melee_kills` | `Array(UInt32)` |  | Hero kills by melee damage; see stats.bullet_kills |
| 102 | `stats.ability_kills` | `Array(UInt32)` |  | Hero kills by ability (spirit) damage. Kills by abilities that deal weapon damage (e.g. Rat King's Scrap Grenade) are in stats.bullet_kills instead |
| 103 | `stats.headshot_kills` | `Array(UInt32)` |  |  |
| 104 | `stats.player_damage_taken` | `Array(UInt32)` |  |  |
| 105 | `stats.max_health` | `Array(UInt32)` |  |  |
| 106 | `stats.weapon_power` | `Array(UInt32)` |  |  |
| 107 | `stats.tech_power` | `Array(UInt32)` |  |  |
| 108 | `stats.shots_hit` | `Array(UInt32)` |  |  |
| 109 | `stats.shots_missed` | `Array(UInt32)` |  |  |
| 110 | `stats.damage_absorbed` | `Array(UInt32)` |  |  |
| 111 | `stats.absorption_provided` | `Array(UInt32)` |  |  |
| 112 | `stats.hero_bullets_hit` | `Array(UInt32)` |  |  |
| 113 | `stats.hero_bullets_hit_crit` | `Array(UInt32)` |  |  |
| 114 | `stats.heal_prevented` | `Array(UInt32)` |  |  |
| 115 | `stats.heal_lost` | `Array(UInt32)` |  |  |
| 116 | `stats.damage_mitigated` | `Array(UInt32)` |  |  |
| 117 | `stats.level` | `Array(UInt32)` |  |  |
| 118 | `stats.gold_source_assists_gold` | `Array(UInt32)` |  |  |
| 119 | `stats.gold_source_team_bonus_gold` | `Array(UInt32)` |  |  |
| 120 | `stats.gold_source_breakable_gold` | `Array(UInt32)` |  |  |
| 121 | `stats.gold_source_ability_assassinate_gold` | `Array(UInt32)` |  |  |
| 122 | `stats.gold_source_item_trophy_collector_gold` | `Array(UInt32)` |  |  |
| 123 | `stats.gold_source_item_cultist_sacrifice_gold` | `Array(UInt32)` |  |  |
| 124 | `stats.gold_source_item_goose_egg_gold` | `Array(UInt32)` |  |  |
| 125 | `rewards_eligible` | `Bool` |  |  |
| 126 | `earned_holiday_award_2025` | `Bool` |  |  |
| 127 | `power_up_buffs.type` | `Array(String)` |  |  |
| 128 | `power_up_buffs.value` | `Array(UInt32)` |  |  |
| 129 | `power_up_buffs.is_permanent` | `Array(Bool)` |  |  |
| 130 | `mvp_rank` | `Nullable(UInt32)` | ✓ |  |
| 131 | `player_tracked_stats` | `Map(UInt32, Int32)` |  | Always empty: Valve's match metadata has carried no player tracked stats (CMsgTrackedStat id -> value) in any stored match (checked over all match_id ranges on 2026-11-26), so t... |
| 132 | `accolades.accolade_id` | `Array(UInt32)` |  |  |
| 133 | `accolades.accolade_stat_value` | `Array(Int32)` |  |  |
| 134 | `accolades.accolade_threshold_achieved` | `Array(Int32)` |  |  |
| 135 | `won` | `Bool` | ✓ |  |
| 136 | `death_details.time_to_kill_s` | `Array(Nullable(Float32))` |  |  |
| 137 | `hero_xp` | `UInt32` |  |  |
| 138 | `hero_equips` | `Array(UInt64)` |  |  |
| 139 | `created_at` | `DateTime` |  |  |
| 140 | `banned_hero_ids` | `Array(UInt8)` |  |  |
| 141 | `hero_build_id` | `Nullable(UInt64)` | ✓ |  |
| 142 | `pregame_hero_id` | `Nullable(UInt32)` |  |  |
| 143 | `demo_processed` | `UInt8` |  |  |
| 144 | `ranked_type` | `Enum8('Invalid' = 0, 'Normal' = 1)` | ✓ |  |
| 145 | `rank_interval` | `Nullable(UInt32)` | ✓ | Ranked interval the match counted for, see ranked_season_intervals. It picks the rank ladder of the flat progress columns. A match queued before an interval ends can start a few... |
| 146 | `player_match_outcome` | `Enum8('Invalid' = 0, 'Win' = 1, 'Loss' = 2, 'Penalized' = 3, 'PenalizedParty' = 4, 'NotScored' = 5)` |  |  |
| 147 | `player_rank_initial_display_rank` | `Nullable(UInt32)` | ✓ | Rank badge the player entered the match with. Badge = tier * 10 + subrank; tiers (badge / 10): 0 Obscurus, 1 Initiate, 2 Seeker, 3 Acolyte, 4 Sentinel, 5 Mystic, 6 Ritualist, 7 ... |
| 148 | `player_rank_initial_flat_progress` | `Nullable(UInt32)` |  | Ladder-wide rank progress the player entered the match with. The ladder depends on rank_interval: a tier spans the sum of the interval's sub_rank_xp in ranked_season_intervals (... |
| 149 | `player_rank_final_flat_progress` | `Nullable(UInt32)` | ✓ | Ladder-wide rank progress the player ended the match with. The ladder depends on rank_interval: a tier spans the sum of the interval's sub_rank_xp in ranked_season_intervals (70... |
| 150 | `player_rank_desired_progress_change` | `Nullable(Int32)` |  | Rank progress change the match was supposed to award, in flat progress points (1000 = one subrank step), before demotion protection is applied. NULL outside ranked matches. |
| 151 | `player_rank_initial_calibration_games` | `Nullable(UInt32)` |  |  |
| 152 | `player_rank_initial_demotion_protection_games` | `Nullable(UInt32)` |  |  |
| 153 | `player_rank_consumed_demotion_protection` | `Nullable(Bool)` |  |  |
| 154 | `player_rank_initial_win_streak` | `Nullable(UInt32)` |  |  |
| 155 | `hero_xp_rewards.hero_id` | `Array(UInt32)` |  |  |
| 156 | `hero_xp_rewards.xp_grant` | `Array(UInt32)` |  |  |
| 157 | `hero_xp_rewards.reason` | `Array(Enum8('Win' = 0, 'Loss' = 1, 'Award' = 2))` |  |  |
| 158 | `average_badge` | `Nullable(UInt32)` | ✓ | Average rank badge of both teams: the team badges are mapped to a contiguous scale (badge - 4 * tier, 6 steps per tier), averaged, rounded and mapped back. Badge = tier * 10 + s... |
| 159 | `corrupted_penalty_seed` | `Nullable(UInt32)` |  |  |
| 160 | `power_up_buffs.pickup_times_s` | `Array(Array(UInt32))` |  |  |
| 161 | `power_up_buffs.pickup_stat_values` | `Array(Array(Float32))` |  |  |
| 162 | `hero_release_votes.category` | `Array(Enum8('MatchCompleted' = 0, 'MatchWon' = 1, 'DailyBonus' = 2))` |  |  |
| 163 | `hero_release_votes.hero_id` | `Array(UInt32)` |  |  |
| 164 | `hero_release_votes.vote_count` | `Array(UInt32)` |  |  |
| 165 | `custom_user_stats` | `Tuple(`Additional Wait Trooper Spawn` Array(Int32), `Bullet Stats - Incoming##HeadshotRate` Array(Int32), `Bullet Stats - Incoming##HitRate` Array(Int32), `Bullet Stats##HeadshotRate` Array(Int32), `Bullet Stats##HeroHitRate` Array(Int32), `Bullet Stats##LuckyShotRate` Array(Int32), `Bullet Stats##StunHeadshotHitRate` Array(Int32), `Bullet Stats##StunHitRate` Array(Int32), `Comeback Gold` Array(Int32), `Comeback Gold Koth` Array(Int32), `Comeback Gold Urn` Array(Int32), `Enemy Hero Accuracy - Incoming##Headshots` Array(Int32), `Enemy Hero Accuracy - Incoming##Hits` Array(Int32), `Enemy Hero Accuracy - Incoming##Shots` Array(Int32), `Enemy Hero Accuracy##Headshots` Array(Int32), `Enemy Hero Accuracy##Hits` Array(Int32), `Enemy Hero Accuracy##Immobile Headshots` Array(Int32), `Enemy Hero Accuracy##Immobile Hits` Array(Int32), `Enemy Hero Accuracy##LuckyShots` Array(Int32), `Enemy Hero Accuracy##Shots` Array(Int32), `Enemy Hero Falloff - Incoming##Max Falloff` Array(Int32), `Enemy Hero Falloff - Incoming##No Falloff` Array(Int32), `Enemy Hero Falloff - Incoming##Partial Falloff` Array(Int32), `Enemy Hero Falloff##Max Falloff` Array(Int32), `Enemy Hero Falloff##No Falloff` Array(Int32), `Enemy Hero Falloff##Partial Falloff` Array(Int32), `Failed Trooper Spawn` Array(Int32), `Incoming Ability Dist##10` Array(Int32), `Incoming Ability Dist##20` Array(Int32), `Incoming Ability Dist##30` Array(Int32), `Incoming Ability Dist##40` Array(Int32), `Incoming Ability Dist##50` Array(Int32), `Incoming Ability Dist##75` Array(Int32), `Incoming Ability Dist##100` Array(Int32), `Incoming Ability Dist##Infinite` Array(Int32), `Incoming Bullet Dist##10` Array(Int32), `Incoming Bullet Dist##20` Array(Int32), `Incoming Bullet Dist##30` Array(Int32), `Incoming Bullet Dist##40` Array(Int32), `Incoming Bullet Dist##50` Array(Int32), `Incoming Bullet Dist##75` Array(Int32), `Incoming Bullet Dist##100` Array(Int32), `Incoming Bullet Dist##Infinite` Array(Int32), `Outgoing Ability Dist##10` Array(Int32), `Outgoing Ability Dist##20` Array(Int32), `Outgoing Ability Dist##30` Array(Int32), `Outgoing Ability Dist##40` Array(Int32), `Outgoing Ability Dist##50` Array(Int32), `Outgoing Ability Dist##75` Array(Int32), `Outgoing Ability Dist##100` Array(Int32), `Outgoing Ability Dist##Infinite` Array(Int32), `Outgoing Bullet Dist##10` Array(Int32), `Outgoing Bullet Dist##20` Array(Int32), `Outgoing Bullet Dist##30` Array(Int32), `Outgoing Bullet Dist##40` Array(Int32), `Outgoing Bullet Dist##50` Array(Int32), `Outgoing Bullet Dist##75` Array(Int32), `Outgoing Bullet Dist##100` Array(Int32), `Outgoing Bullet Dist##Infinite` Array(Int32), `Parry Miss` Array(Int32), `Parry Success` Array(Int32), `PowerUp Gold` Array(Int32), `PowerUp Permanent` Array(Int32), `PowerUp Temp` Array(Int32), `Trooper Kill Excluded` Array(Int32), `Unspent AP Minutes` Array(Int32), `Unspent Gold Minutes` Array(Int32))` |  | custom stats recorded for players of any hero, one field per stat name: one value per stats tick (stats.time_stamp_s), delta-encoded: the first element is the value, each later ... |
| 166 | `custom_user_stats_other` | `Map(LowCardinality(String), Array(Int32))` |  | the custom stats without a field in custom_user_stats (hero-specific ones such as Celeste##..., and names newer than that column), as stat name -> delta-encoded values like there |
