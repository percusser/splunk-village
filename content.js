// SCENARIO: the default pack. Everything a scenario can change is here; the engine and the map hold none of it.
// A pack replaces this by setting window.__ENGINE_CONTENT__ before the page loads (tools/content/inject-pack.mjs).
// The people and readables below are the engine's test content; the names, lines, why-lines, objectives, hints and questions are marked sample text.
// Pack shape: see README.md. Check a pack with: node ../../tools/check.mjs exploration <pack.json> --strict
export default {
  "id": "default",
  "title": "First day at Splunk",
  "version": "1.0.0",
  "intro": "Sample text: your first week goes faster when you know who to ask and where to look.",
  "map": "splunk-office",
  "start": "start",
  "people": [
    {
      "id": "keiko",
      "model": "keiko",
      "post": {
        "type": "seat",
        "near": [
          -3.36,
          -13.35
        ],
        "clip": "sit-type"
      }
    },
    {
      "id": "carlos",
      "model": "carlos",
      "post": {
        "type": "seat",
        "near": [
          -4.62,
          -11.15
        ],
        "clip": "sit-type"
      }
    },
    {
      "id": "noor",
      "model": "noor",
      "post": {
        "type": "seat",
        "near": [
          -0.16,
          -11.15
        ],
        "clip": "sit-type"
      }
    },
    {
      "id": "jonas",
      "model": "jonas",
      "post": {
        "type": "seat",
        "near": [
          2.64,
          -13.35
        ],
        "clip": "sit-type"
      }
    },
    {
      "id": "greta",
      "model": "greta",
      "post": {
        "type": "seat",
        "near": [
          -6.16,
          -6.45
        ],
        "clip": "sit-type"
      },
      "name": "Greta",
      "role": "Designer (sample)"
    },
    {
      "id": "hiroshi",
      "model": "hiroshi",
      "post": {
        "type": "seat",
        "near": [
          2.64,
          -8.65
        ],
        "clip": "sit-idle"
      },
      "name": "Hiroshi",
      "role": "Engineer (sample)",
      "talk": {
        "lines": [
          "Sample text: hello. I am heads down on a deadline, so I will be quick."
        ]
      }
    },
    {
      "id": "tomasz",
      "model": "tomasz",
      "post": {
        "type": "seat",
        "near": [
          15.98,
          2.5
        ],
        "clip": "sit-type"
      },
      "name": "Tomasz",
      "role": "Support (sample)"
    },
    {
      "id": "henrietta",
      "model": "henrietta",
      "post": {
        "type": "seat",
        "near": [
          -12.65,
          -1.05
        ],
        "clip": "sit-idle",
        "hands": "lap",
        "group": "reception"
      },
      "name": "Henrietta",
      "role": "Reception (sample)"
    },
    {
      "id": "wendell",
      "model": "wendell",
      "post": {
        "type": "stand",
        "at": [
          -12.45,
          -3.35
        ],
        "face": "henrietta",
        "group": "reception"
      },
      "name": "Wendell",
      "role": "Facilities (sample)",
      "required": true,
      "talk": {
        "lines": [
          "Sample text: if a light is out or a door sticks, tell me.",
          "Sample text: I am usually by the reception desk."
        ]
      }
    },
    {
      "id": "odette",
      "model": "odette",
      "post": {
        "type": "seat",
        "near": [
          0.72,
          -2.32
        ],
        "clip": "sit-idle",
        "group": "meeting-a"
      },
      "name": "Odette",
      "role": "Meeting host (sample)"
    },
    {
      "id": "deshawn",
      "model": "deshawn",
      "post": {
        "type": "seat",
        "near": [
          2.98,
          -0.48
        ],
        "clip": "sit-idle",
        "group": "meeting-a"
      }
    },
    {
      "id": "sunniva",
      "model": "sunniva",
      "post": {
        "type": "seat",
        "near": [
          4.05,
          -1.4
        ],
        "clip": "sit-idle",
        "group": "meeting-a"
      }
    },
    {
      "id": "kofi",
      "model": "kofi",
      "post": {
        "type": "stand",
        "at": [
          -3.35,
          4.9
        ],
        "face": "pilar",
        "group": "cafe"
      },
      "name": "Kofi",
      "role": "Cafe lead (sample)",
      "required": true,
      "talk": {
        "prompt": "Sample text: ask me anything. I have been here since the cafe opened.",
        "topics": [
          {
            "id": "badge",
            "label": "How do I get a badge?",
            "lines": [
              "Sample text: ask the front desk. They print it while you wait."
            ]
          },
          {
            "id": "lunch",
            "label": "Where do people eat lunch?",
            "lines": [
              "Sample text: here in the cafe, or in the lounge by the windows.",
              "Sample text: the lounge is quieter."
            ]
          },
          {
            "id": "statue",
            "label": "What is the statue in the lobby?",
            "lines": [
              "Sample text: that is Buttercup. Read the plaque beside it."
            ]
          }
        ]
      }
    },
    {
      "id": "pilar",
      "model": "pilar",
      "post": {
        "type": "stand",
        "at": [
          -4.45,
          5.5
        ],
        "face": "kofi",
        "group": "cafe"
      },
      "name": "Pilar",
      "role": "Cafe (sample)"
    },
    {
      "id": "marisol",
      "model": "marisol",
      "post": {
        "type": "stand",
        "at": [
          -12.55,
          -7.95
        ],
        "face": "guest",
        "group": "lobby"
      },
      "name": "Marisol",
      "role": "Front desk (sample)",
      "required": true,
      "talk": {
        "lines": [
          "Sample text: welcome in. I am Marisol, and I run the front desk.",
          "Sample text: the binder on the reception desk says where everything is."
        ]
      }
    },
    {
      "id": "guest",
      "model": "hifi-dude-rigged",
      "post": {
        "type": "stand",
        "at": [
          -11.45,
          -7.4
        ],
        "face": "marisol",
        "group": "lobby"
      }
    },
    {
      "id": "soojin",
      "model": "soojin",
      "post": {
        "type": "stand",
        "at": [
          13.15,
          -8.5
        ],
        "yaw": 1.3,
        "face": "tobias",
        "group": "lounge"
      },
      "name": "Soojin",
      "role": "Lounge (sample)"
    },
    {
      "id": "tobias",
      "model": "tobias",
      "post": {
        "type": "stand",
        "at": [
          14.35,
          -8.1
        ],
        "face": "soojin",
        "group": "lounge"
      }
    },
    {
      "id": "beatrix",
      "model": "beatrix",
      "post": {
        "type": "route",
        "points": [
          [
            7.1,
            -2.6,
            2
          ],
          [
            7.1,
            13.6,
            1.5
          ]
        ]
      }
    },
    {
      "id": "nneka",
      "model": "nneka",
      "post": {
        "type": "route",
        "points": [
          [
            -7.6,
            1.8,
            1.5
          ],
          [
            -7.6,
            12.6,
            2
          ]
        ]
      }
    }
  ],
  "readables": {
    "areas": {
      "lobby": "Lobby"
    },
    "items": [
      {
        "id": "buttercup",
        "area": "lobby",
        "kind": "plaque",
        "title": "Buttercup",
        "where": "Plaque on the statue",
        "blocks": [
          {
            "p": "This is sample text at a real length. A plaque is the short kind of reading: a few paragraphs you take in while you stand in front of the thing, about as much as a museum label or the sign beside a public statue."
          },
          {
            "p": "The first paragraph says what you're looking at. The second says why it is here and why it matters to the people who work in this building. Each paragraph is a few sentences, written in plain words."
          },
          {
            "p": "A plaque can name **a person to ask** or **a place to visit next**, and what you read goes into your notebook so you can find it again without coming back."
          },
          {
            "h": "Where to go next"
          },
          {
            "links": [
              {
                "title": "Sample resource one",
                "desc": "One line on what you'll find there"
              },
              {
                "title": "Sample resource two",
                "desc": "One line on what you'll find there"
              }
            ]
          }
        ],
        "required": true
      },
      {
        "id": "reception-binder",
        "area": "lobby",
        "kind": "long",
        "title": "Finding your way around",
        "where": "Binder on the reception desk",
        "blocks": [
          {
            "h": "Your first day"
          },
          {
            "p": "This is sample text at a real length, laid out the way a binder, a guide or a resource page reads in the game. A long read opens wider than a plaque, the text is a size larger, and the lines stop at a comfortable length."
          },
          {
            "p": "Long reads are split into pages that fit the screen. You turn pages with the arrow keys or the buttons below, and the page count shows how far through you are."
          },
          {
            "h": "What a page can hold"
          },
          {
            "p": "A page holds paragraphs, headings and short lists:"
          },
          {
            "ul": [
              "**Steps**, like the order to set up your laptop or request access.",
              "**People and places**, so you know who to ask and where to go.",
              "**Links to the real resource**, so the game points to the page you will use on the job."
            ]
          },
          {
            "h": "Where things are"
          },
          {
            "p": "This second section is here to fill more pages. The lobby has the reception desk, the statue and the badge gates. The cafe is past the feature wall, the desks are to the east, and the meeting rooms line the hallway."
          },
          {
            "p": "Each area of the building has its own things to read. The notebook counts what you've found in each one, so you can tell which areas you haven't finished."
          },
          {
            "h": "Getting help"
          },
          {
            "p": "Anyone at a desk can point you somewhere. People in the cafe and the lounge are usually up for a chat, and the reception desk is the place to start when you don't know where to start."
          },
          {
            "p": "When you close a binder halfway, it opens again on the page where you stopped."
          },
          {
            "h": "Where to go next"
          },
          {
            "links": [
              {
                "title": "Sample resource one",
                "desc": "One line on what you'll find there"
              },
              {
                "title": "Sample resource two",
                "desc": "One line on what you'll find there"
              },
              {
                "title": "Sample resource three",
                "desc": "One line on what you'll find there"
              }
            ]
          }
        ],
        "required": true
      },
      {
        "id": "swag-shelf",
        "area": "lobby",
        "kind": "plaque",
        "title": "Swag shelf",
        "where": "Shelf beside reception",
        "blocks": [
          {
            "p": "This is sample text for a resource stand. A stand is a short read with a list of things to open, one row each."
          },
          {
            "links": [
              {
                "title": "Sample resource one",
                "desc": "One line on what you'll find there"
              },
              {
                "title": "Sample resource two",
                "desc": "One line on what you'll find there"
              }
            ]
          }
        ]
      }
    ]
  },
  "progress": {
    "mode": "hints",
    "hints": {
      "marisol": "Sample text: the front desk is in the lobby. Look for the statue.",
      "kofi": "Sample text: the cafe is past the feature wall.",
      "wendell": "Sample text: he is near the reception desk.",
      "buttercup": "Sample text: the statue in the lobby has a plaque.",
      "reception-binder": "Sample text: the binder is on the reception desk."
    }
  },
  "why": [
    "In your first week you will need help, and it goes faster when you know who to ask.",
    "You will know who helps with what, and where to find your first-day guide."
  ],
  "objectives": [
    {
      "id": "o-people",
      "move": "Meet the people who help you",
      "text": "Meet the people who help you on your first day.",
      "mistakes": ["Sample text: skips the front desk and asks a stranger.", "Sample text: does not know who fixes a door or a light."]
    },
    {
      "id": "o-places",
      "move": "Find your way around the lobby",
      "text": "Find your way around the lobby and the first-day binder.",
      "mistakes": ["Sample text: walks the floor without reading the binder.", "Sample text: does not know where the cafe is."]
    }
  ],
  "enablement": { "audience": "New hires", "proficiency": "L1", "level": 100, "measurement": "K1" },
  "objectiveMap": {
    "o-people": [
      "/people/14",
      "/people/12",
      "/people/8"
    ],
    "o-places": [
      "/readables/items/0",
      "/readables/items/1"
    ]
  },
  "questions": {
    "when": "person",
    "person": "marisol",
    "after": "all-required",
    "items": [
      {
        "id": "q-binder",
        "text": "Sample question: where would you look first to find your way around?",
        "choices": [
          "The binder on the reception desk",
          "The cafe menu",
          "A meeting room door"
        ],
        "answer": 0,
        "why": "Sample text: the binder is the first-day guide."
      },
      {
        "id": "q-statue",
        "text": "Sample question: what is the statue in the lobby called?",
        "choices": [
          "Buttercup",
          "Marisol",
          "Greta"
        ],
        "answer": 0,
        "why": "Sample text: its plaque says Buttercup."
      }
    ]
  }
};
