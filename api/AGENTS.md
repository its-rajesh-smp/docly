# AGENTS.md

1. No need to write any testcases for the API platform, including controller, service, reposotory and other utilitis.

2. Make sure to follow existing struture. Make sure to focus on human readability
3. Keep repositories private to their owning module. When another module needs access, export and use the owning service. For shared transactions, pass the transaction client through the service to its repository.
