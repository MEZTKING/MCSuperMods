# Home rows

Point `homeRows` (Tier 1, data; experimental). One row of cards on Home, after the showcase (no mod open) or after **My things**, in the manifest's `data` file:

```json
{
  "homeRows": [
    {
      "title": "Welcome kit",
      "cards": [
        { "title": "Add a welcome", "sentence": "A message every player reads when the world loads.", "opens": { "type": "command", "id": "sample.welcome.add" } },
        { "title": "Welcome example", "sentence": "A finished welcome to start from.", "opens": { "type": "example", "id": "sample-welcome-example" } }
      ]
    }
  ]
}
```

- At most one row a plugin and 12 cards a row. The row is always headed with the plugin's name.
- A card opens only the plugin's **own** starter, example or command (`opens.type` `starter`, `example` or `command`). A card that names anything else is left out, with a note under **On Home** on the plugin's card.
- `picture` names a PNG in the package, at most 64 KB and 512 pixels a side; without one the app draws a stand-in.
- A card's title and sentence are translated with the plugin's [text](text.md).
