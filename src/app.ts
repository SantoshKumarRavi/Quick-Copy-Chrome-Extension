import { ChromeEntryRepository } from "./repositories/EntryRepository.js";
import { BackupService } from "./services/BackupService.js";
import { ClipboardService } from "./services/ClipboardService.js";
import { EntryService } from "./services/EntryService.js";
import { SearchService } from "./services/SearchService.js";
import { AppController } from "./ui/AppController.js";

const app = new AppController(
  new EntryService(new ChromeEntryRepository()),
  new SearchService(),
  new ClipboardService(),
  new BackupService(),
);

void app.start();
