# Blueprint & Asset Brief Schema

## 1. `galgame-blueprint.json`

Validated deterministically by `cli/validate-blueprint.mjs`.

```json
{
  "meta": {
    "slug": "seaside-promise",
    "title": "晴空与海风的约定",
    "subtitle": "海滨学园恋爱物语",
    "genre": "校园恋爱 · 清快日常",
    "tone": "清快明亮、温柔治愈、轻喜剧",
    "creator": "Original Author",
    "tags": ["校园", "恋爱", "日常"]
  },
  "themePreset": "jp-sky-breeze",
  "protagonist": {
    "name": "你",
    "description": "刚转学到海滨小镇学园的高二学生。"
  },
  "world": {
    "setting": "面朝蔚蓝海湾的私立樱海学园与宁静的坡道小镇……",
    "rules": [
      "始终保持轻松明快的日式恋爱轻小说氛围",
      "不得替玩家越权做出表白或决定性选择"
    ],
    "writingStyle": "清快自然的日式 Galgame 对白节奏，中文对话统一使用「」。"
  },
  "storyArc": {
    "plotSource": "user_approved_linear",
    "premise": "为了保住面临废部的天文社，你与青梅竹马苍空约定在学园祭前完成一场海边观星展。",
    "chapters": [
      {
        "id": "ch1",
        "title": "海风吹过的教室",
        "objective": "熟悉学园环境，答应帮苍空重启天文社招新",
        "summary": "放学后的临海教室与天台初遇，定下共同目标。",
        "keyEvents": ["天台偶遇与海风对话", "发现旧天文望远镜"],
        "cgTriggers": ["rooftop_breeze"],
        "advanceCondition": "玩家正式加入天文社并定下首次招新计划"
      }
    ],
    "endings": [
      {
        "id": "true_end",
        "title": "晴空下的两人约定",
        "condition": "好感度 >= 80 且成功举办海边观星展",
        "description": "夏末海风中，两人在天台见证了最清澈的星空。"
      }
    ]
  },
  "enabledModules": ["relationship", "phone", "schedule", "map", "inventory"],
  "stats": [
    { "id": "club_prep", "label": "社团筹备度", "min": 0, "max": 100, "initial": 15, "unit": "%" }
  ],
  "characters": [
    {
      "id": "aoi",
      "name": "苍空",
      "title": "天文社代理部长",
      "role": "女主角",
      "themeColor": "#7ab8ef",
      "appearance": "浅亚麻短发配淡蓝丝带，米白色针织开衫配白衬衫与深蓝百褶裙。",
      "personality": "温柔清朗、认真又带一点天然迷糊。",
      "speechStyle": "语气温和轻快，害羞时会略微结巴。",
      "relationshipToPlayer": "同班同学，略带期待地想拉你入社。",
      "initialAffection": 30,
      "expressions": [
        { "id": "normal", "label": "微笑" },
        { "id": "happy", "label": "开心" },
        { "id": "shy", "label": "害羞" },
        { "id": "surprised", "label": "惊讶" }
      ]
    }
  ],
  "locations": [
    {
      "id": "classroom",
      "name": "临海教室",
      "description": "阳光洒满木质课桌、推开窗就能望见大海的教室。",
      "defaultBg": "classroom",
      "mapX": 35,
      "mapY": 55
    },
    {
      "id": "rooftop",
      "name": "海景天台",
      "description": "微风与樱花瓣拂过的学园天台，天文社的秘密据点。",
      "defaultBg": "rooftop",
      "mapX": 68,
      "mapY": 32
    }
  ],
  "opening": {
    "sceneTitle": "海风吹过的教室",
    "timeLabel": "Day 01 · 15:40",
    "locationId": "classroom",
    "summary": "放学后的教室里，苍空望向窗外的海面，向你发出了邀请。",
    "script": [
      "@bg classroom",
      "@show aoi center normal",
      "[narrator]四月的海风顺着半开的窗户拂进来，带着淡淡的咸味与樱花香。",
      "[aoi][normal]从这里看过去，今天的海面也离我们好近呢。",
      "[aoi][happy][jump]对了——放学后如果有空的话，要不要陪我去天台看看？"
    ],
    "choices": [
      { "id": "c1", "text": "「好啊，正好我也想去吹吹海风」", "tone": "warm" },
      { "id": "c2", "text": "「天台？你是不是藏了什么秘密？」", "tone": "curious" },
      { "id": "c3", "text": "「先请我喝一瓶汽水我就去」", "tone": "bold" }
    ]
  },
  "initialModuleData": {
    "smsThreads": {},
    "socialPosts": [],
    "scheduleSlots": [],
    "morningReport": {
      "headline": "樱海学园晨报",
      "weather": "晴 · 微风 21°C",
      "rumor": "听说旧天文社今年如果凑不齐社员就要被回收活动室了。"
    },
    "items": []
  },
  "assets": {
    "titleBg": "backgrounds/rooftop.png",
    "mapImage": "ui/town-map.png",
    "backgrounds": {
      "classroom": "backgrounds/classroom.png",
      "rooftop": "backgrounds/rooftop.png"
    },
    "cgs": {},
    "sprites": {
      "aoi": {
        "normal": "characters/aoi/normal.png",
        "happy": "characters/aoi/happy.png",
        "shy": "characters/aoi/shy.png",
        "surprised": "characters/aoi/surprised.png"
      }
    },
    "avatars": {
      "aoi": "characters/aoi/normal.png"
    },
    "items": {}
  }
}
```

## 2. Genre-Adaptive Module Selection Guide

Enable ONLY modules that fit the source card & finalized linear story:

| Module ID | When to Enable | Worldbook Modes Auto-Added |
| :--- | :--- | :--- |
| `relationship` | Almost all cards (heroine/cast affinity, chapter progress, custom stats) | Uses `[TAG:SYSTEM_BASE]` & `[TAG:ROLE_*]` |
| `phone` | Modern, campus, urban, slice-of-life cards where texting/social feeds fit | `[TAG:MODE_SMS]`, `[TAG:MODE_SOCIAL]` |
| `schedule` | Campus, daily life, management/raising SLG with time slots or morning news | `[TAG:MODE_PLAN]`, `[TAG:MODE_MORNING]` |
| `map` | Multi-location exploration (school campus, town, fantasy world, investigation) | Uses `locations[]` + `assets.mapImage` |
| `inventory` | Mystery clues, RPG items/equipment, keepsakes & gifts | `[TAG:MODE_ITEM]` |

## 3. `asset-brief.json`

```json
{
  "slug": "seaside-promise",
  "stylePreset": "jp-sky-breeze",
  "items": [
    {
      "outputPath": "characters/aoi/normal.png",
      "kind": "sprite",
      "transparent": true,
      "size": "1024x1536",
      "styleRef": ".agents/skills/card-to-galgame/references/style-refs/sprite-style-ref.png",
      "prompt": "..."
    }
  ]
}
```
