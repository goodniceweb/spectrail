# todo/reminders Specification

## Purpose

When the app reminds the user about an item, and when it stays quiet.

## Requirements

### Requirement: Remind once

The app SHALL send one reminder for an item, at the time that the user chose.

#### Scenario: A reminder at the chosen time

- **GIVEN** the item "Call Ann" with a reminder at 9:00
- **WHEN** it is 9:00
- **THEN** the app sends one reminder for "Call Ann"

### Requirement: No reminder for done items

The app SHALL NOT send a reminder for an item that is done.

#### Scenario: The item is done before the reminder

- **GIVEN** the done item "Call Ann" with a reminder at 9:00
- **WHEN** it is 9:00
- **THEN** the app sends no reminder
