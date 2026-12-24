# AGENTS.md

1. No need to write any testcases for the API platform, including controller, service, reposotory and other utilitis.

2. Make sure to follow existing struture. Make sure to focus on human readability

3. Keep repositories private to their owning module. When another module needs access, export and use the owning service. For shared transactions, pass the transaction client through the service to its repository.

4. Use multiline JSDoc for every named function and method, including private helpers. Skip constructors. Start with a short summary, then add one `@param` per argument in declaration order. Include `@returns` when the result needs explanation and `@throws` for relevant errors. Keep service and repository comments current, including transaction behavior. Avoid empty tags and repeating TypeScript types.

5. Create a module's `utils/` directory only when adding its first standalone helper. Remove the directory when the last helper is removed. With 1–9 utilities, group them in `utils/<module>.util.ts`, such as `file/utils/file.util.ts`. At 10 or more, split all utilities into one file per function using its kebab-case name, such as `utils/file-version.util.ts` for `fileVersion`. Keep business logic and operations that need injected dependencies in their services or repositories.

6. Name request schemas and DTOs by operation and resource. For general updates, use `Update<Resource>Schema` and `Update<Resource>Dto`, such as `UpdateThreadSchema` and `UpdateThreadDto`. Leave individual field names out of these names so the same contract can grow as more fields become editable.
