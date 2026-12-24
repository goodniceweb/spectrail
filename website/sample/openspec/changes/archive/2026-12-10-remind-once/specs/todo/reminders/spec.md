## ADDED Requirements

### Requirement: Remind once

The app SHALL send one reminder for an item, at the time that the user chose.

#### Scenario: A reminder at the chosen time

- **GIVEN** the item "Call Ann" with a reminder at 9:00
- **WHEN** it is 9:00
- **THEN** the app sends one reminder for "Call Ann"
