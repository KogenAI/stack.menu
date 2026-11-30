Feature: Sponsors page leads with the coding-agent session
  This feature checks the built public sponsors page with no model call or login; the width is measured in headless Google Chrome.

  Background:
    Given sponsors-page-agent-first-html: a built copy of the project

  Scenario: 1. Opening names the coding-agent session
    Then sponsors-page-agent-first-html: the first group after the page heading presents the coding-agent session as the primary use case
    Then sponsors-page-agent-first-html: the first group states when an optional disclosed sponsor tool fits a developer's task
    Then sponsors-page-agent-first-html: the first group states what the agent does after the user chooses the tool

  Scenario: 2. Bruno demo, control case and kept content stay with no overclaims
    Then sponsors-page-agent-first-html: the page keeps the real Bruno demo and its control case
    Then sponsors-page-agent-first-html: the page keeps the sponsor profile, the editorial independence statement and the homepage card explanation
    Then sponsors-page-agent-first-html: the page text makes no measured agent share, guaranteed mention or automatic inclusion claim

  Scenario: 3. No commercial figures or analytics names, protections beside the offer
    Then sponsors-page-agent-first-html: the built HTML has no price, discount, traffic or campaign figure
    Then sponsors-page-agent-first-html: the built HTML has no Plausible or Cloudflare mention and no dashboard link
    Then sponsors-page-agent-first-html: the visitor protections explanation is in the same section as the offer

  Scenario: 4. Inquiry link reaches the verified product contact
    Then sponsors-page-agent-first-html: the page has a plain inquiry link with link text
    Then sponsors-page-agent-first-html: following the inquiry link reaches the existing verified product contact

  Scenario: 5. Footer link, sitemap, head and width
    When sponsors-page-agent-first-html: an anonymous visitor opens the built page "/"
    When sponsors-page-agent-first-html: an anonymous visitor opens the built page "/library/"
    Then sponsors-page-agent-first-html: each opened page has a crawlable footer link that reaches the built sponsors page
    Then sponsors-page-agent-first-html: the sitemap lists the sponsors page exactly once
    Then sponsors-page-agent-first-html: the sponsors page has one canonical URL, a title and a description and no second route
    Then sponsors-page-agent-first-html: the sponsors page scroll width in headless Google Chrome is no wider than the viewport at 360 and at 1280 pixels
