package com.kirzhq.home;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/notes")
public class NoteController {
    private final NoteRepository notes;

    public NoteController(NoteRepository notes) {
        this.notes = notes;
    }

    @GetMapping
    List<NoteRepository.Note> list() {
        return notes.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    NoteRepository.Note create(@RequestBody CreateNote request) {
        return notes.create(validate(request.text()), request.folderId());
    }

    @PutMapping("/{id}")
    NoteRepository.Note update(@PathVariable long id, @RequestBody CreateNote request) {
        NoteRepository.Note updated = notes.update(id, validate(request.text()), request.folderId());
        if (updated == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Заметка не найдена");
        return updated;
    }

    private String validate(String source) {
        String text = source == null ? "" : source.trim();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Текст заметки не может быть пустым");
        }
        if (text.length() > 10_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Заметка слишком длинная");
        }
        return text;
    }

    @DeleteMapping("/{id}")
    Map<String, Boolean> delete(@PathVariable long id) {
        if (!notes.delete(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Заметка не найдена");
        }
        return Map.of("deleted", true);
    }

    @GetMapping("/{id}/revisions")
    List<NoteRepository.Revision> revisions(@PathVariable long id) { return notes.revisions(id); }

    @GetMapping("/folders")
    List<NoteRepository.Folder> folders() { return notes.folders(); }

    @PostMapping("/folders")
    @ResponseStatus(HttpStatus.CREATED)
    NoteRepository.Folder createFolder(@RequestBody FolderRequest request) {
        String name = request.name() == null ? "" : request.name().trim();
        if (name.isEmpty() || name.length() > 120) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректное название папки");
        return notes.createFolder(name);
    }

    @DeleteMapping("/folders/{id}")
    Map<String, Boolean> deleteFolder(@PathVariable long id) {
        if (!notes.deleteFolder(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Папка не найдена");
        return Map.of("deleted", true);
    }

    @PutMapping("/folders/{id}")
    NoteRepository.Folder renameFolder(@PathVariable long id, @RequestBody FolderRequest request) {
        String name = folderName(request.name());
        NoteRepository.Folder folder = notes.renameFolder(id, name);
        if (folder == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Папка не найдена");
        return folder;
    }

    private String folderName(String source) {
        String name = source == null ? "" : source.trim();
        if (name.isEmpty() || name.length() > 120) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректное название папки");
        return name;
    }

    record CreateNote(String text, Long folderId) {}
    record FolderRequest(String name) {}
}
