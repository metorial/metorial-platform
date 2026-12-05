# `@lowerdeck/friendly-id`

Readable ids like `brave-otter-3`: a random adjective, animal and number. Safe to use as a hostname
label or a placeholder name.

```typescript
import { generateFriendlyId } from '@lowerdeck/friendly-id';

generateFriendlyId(); // 'brave-otter-3'
generateFriendlyId({ maxNumber: 99 }); // 'quiet-lynx-47'
```
