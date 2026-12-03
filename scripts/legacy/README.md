# Retired scripts: do not restore or execute

Earlier versions contained 22 one-off scripts. Some embedded authentication information or printed sensitive values. Their executable files were removed from current source and are no longer supported for build, test, deployment, or recovery.

Old commits and pull request refs may still contain copies. Removing a file from `main` does not erase the history or invalidate a disclosed credential.

Do not run the historical scripts, restore old credentials, or publish them in issues or documentation. Use the maintained synthetic tests in [the test directory](../../tests/) and fresh private credentials for each installation. [Issue #4](https://github.com/mohammadrezamie/DarsChin/issues/4) tracks historical remediation.
