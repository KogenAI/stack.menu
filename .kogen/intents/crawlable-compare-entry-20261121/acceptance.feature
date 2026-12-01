Feature: Find the stack comparison page from the public library
  A site visitor can open the compare page without first selecting stacks, including before any page script runs.

  Background:
    Given crawlable-compare-entry-20261121: a fresh production build

  Scenario: Follow the ordinary compare link from the built homepage
    Then crawlable-compare-entry-20261121: at desktop width the homepage library link leads to exactly one ordinary visible Compare stacks link to "/compare/" above the first stack group before scripts and with scripts enabled
    And crawlable-compare-entry-20261121: at mobile width the homepage library link leads to exactly one ordinary visible Compare stacks link to "/compare/" above the first stack group before scripts and with scripts enabled

  Scenario: Keep the existing interactive stack comparison
    Then crawlable-compare-entry-20261121: at desktop width the switch and tray keep the zero, two and three selection behavior and follow the same preselected compare URLs
    And crawlable-compare-entry-20261121: at mobile width the switch and tray keep the zero, two and three selection behavior and follow the same preselected compare URLs

  Scenario: Preserve the canonical compare route
    Then crawlable-compare-entry-20261121: the built compare page canonical and the single sitemap entry are "https://stack.menu/compare/"
