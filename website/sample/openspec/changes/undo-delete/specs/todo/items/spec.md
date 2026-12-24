## ADDED Requirements

### Requirement: Undo a delete

The app SHALL offer to undo a delete for 10 seconds.

#### Scenario: Undo in time

- **GIVEN** the item "Buy milk"
- **WHEN** the user deletes it and chooses "Undo"
- **THEN** the item "Buy milk" is back in its place
