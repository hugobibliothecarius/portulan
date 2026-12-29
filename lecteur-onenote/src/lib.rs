// Lit une section de OneNote (fichier .one) avec onenote_parser, et retourne son contenu en JSON.
// Ce programme n'a accès à aucun fichier : il reçoit les octets d'une section, et rend du texte. La mise en Markdown est dans src/main/onenote-markdown.js.
// Après un changement, dans ce dossier : cargo build --release --locked --target wasm32-unknown-unknown, puis copier target/wasm32-unknown-unknown/release/lecteur_onenote.wasm dans src/main/onenote.wasm.
use onenote_parser::contents::{Content, EmbeddedObject, OutlineElement, OutlineItem, RichText, Table};
use onenote_parser::page::{Page, PageContent};
use onenote_parser::{FileSystem, Parser};
use serde_json::{json, Value};
use std::io::{Error, Read};
use typed_path::{TypedPath, TypedPathBuf};

// onenote_parser demande un système de fichiers. Celui-ci est vide.
#[derive(Clone, Copy)]
struct Aucun;
impl FileSystem for Aucun {
    fn is_directory(&self, _: TypedPath) -> Result<bool, Error> { Ok(false) }
    fn read_dir(&self, _: TypedPath) -> Result<Vec<TypedPathBuf>, Error> { Ok(vec![]) }
    fn read_file(&self, _: TypedPath) -> Result<Vec<u8>, Error> { Ok(vec![]) }
    fn write_file(&self, _: TypedPath, _: &[u8]) -> Result<(), Error> { Ok(()) }
    fn stream_to_file(&self, _: TypedPath, _: &mut dyn Read) -> Result<(), Error> { Ok(()) }
    fn make_dir(&self, _: TypedPath) -> Result<(), Error> { Ok(()) }
    fn canonicalize(&self, chemin: TypedPath) -> Result<TypedPathBuf, Error> { Ok(chemin.to_path_buf()) }
    fn exists(&self, _: TypedPath) -> Result<bool, Error> { Ok(false) }
}

// Les positions sont comptées en unités UTF-16, comme dans JavaScript.
fn decrire_texte(texte: &RichText) -> Value {
    let style = texte.paragraph_style();
    let passages: Vec<Value> = texte.text_run_formatting().iter().enumerate().map(|(rang, forme)| json!({
        "fin": texte.text_run_indices().get(rang),
        "gras": forme.bold(), "italique": forme.italic(), "barre": forme.strikethrough(), "masque": forme.hidden(),
    })).collect();
    let liens: Vec<Value> = texte.hyperlinks().iter().map(|lien| json!({ "cible": lien.target(), "debut": lien.start(), "fin": lien.end() })).collect();
    // Une case à cocher est un indicateur dont l'icône est une case.
    let tache = texte.note_tags().iter()
        .find(|indicateur| indicateur.definition().is_some_and(|definition| format!("{:?}", definition.shape()).contains("CheckBox")))
        .map(|indicateur| indicateur.item_status().completed());
    json!({
        "type": "texte", "texte": texte.text(), "style": style.style_id(), "gras": style.bold(), "italique": style.italic(), "barre": style.strikethrough(),
        "passages": passages, "liens": liens, "tache": tache,
        "encre": texte.embedded_objects().iter().any(|objet| matches!(objet, EmbeddedObject::Ink(_))),
    })
}

fn decrire_tableau(tableau: &Table) -> Value {
    let rangees: Vec<Value> = tableau.contents().iter().map(|rangee| rangee.contents().iter()
        .map(|cellule| cellule.contents().iter().map(decrire_element).collect::<Vec<_>>()).collect::<Vec<_>>().into()).collect();
    json!({ "type": "tableau", "rangees": rangees })
}

fn decrire_contenu(contenu: &Content) -> Value {
    match contenu {
        Content::RichText(texte) => decrire_texte(texte),
        Content::Table(tableau) => decrire_tableau(tableau),
        Content::Image(_) => json!({ "type": "image" }),
        Content::Ink(_) => json!({ "type": "encre" }),
        Content::EmbeddedFile(fichier) => json!({ "type": "fichier", "nom": fichier.filename() }),
        Content::Unknown => json!({ "type": "inconnu" }),
    }
}

// Une liste numérotée a la place d'un numéro dans son format : le caractère U+FFFD.
fn decrire_element(element: &OutlineElement) -> Value {
    let liste = element.list_contents().first().map(|liste| if liste.list_format().contains(&'\u{fffd}') { "nombres" } else { "puces" });
    json!({
        "liste": liste,
        "contenu": element.contents().iter().map(decrire_contenu).collect::<Vec<_>>(),
        "enfants": decrire_elements(element.children()),
    })
}

fn decrire_elements(elements: &[OutlineItem]) -> Vec<Value> {
    elements.iter().flat_map(|element| match element {
        OutlineItem::Element(element) => vec![decrire_element(element)],
        OutlineItem::Group(groupe) => decrire_elements(groupe.outlines()),
    }).collect()
}

fn decrire_page(page: &Page) -> Value {
    let blocs: Vec<Value> = page.contents().iter().flat_map(|contenu| match contenu {
        PageContent::Outline(bloc) => decrire_elements(bloc.items()),
        PageContent::Image(_) => vec![json!({ "contenu": [{ "type": "image" }], "enfants": [] })],
        PageContent::Ink(_) => vec![json!({ "contenu": [{ "type": "encre" }], "enfants": [] })],
        PageContent::EmbeddedFile(fichier) => vec![json!({ "contenu": [{ "type": "fichier", "nom": fichier.filename() }], "enfants": [] })],
        PageContent::Unknown => vec![json!({ "contenu": [{ "type": "inconnu" }], "enfants": [] })],
    }).collect();
    json!({
        "id": page.link_target_id(), "titre": page.title_text(),
        "aTitre": page.title().is_some_and(|titre| titre.contents().iter().any(|bloc| decrire_elements(bloc.items()).iter().any(a_texte))),
        "creation": page.created_time().unix_timestamp(), "modification": page.updated_time().unix_timestamp(), "blocs": blocs,
    })
}
fn a_texte(element: &Value) -> bool {
    element["contenu"].as_array().is_some_and(|contenus| contenus.iter().any(|contenu| contenu["texte"].as_str().is_some_and(|texte| !texte.trim().is_empty())))
}

// Réserve la place des octets à lire.
#[no_mangle]
pub extern "C" fn reserver(taille: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; taille].into_boxed_slice()) as *mut u8
}

// Lit les octets placés à cet endroit. Retourne la place du JSON (32 bits de gauche) et sa taille (32 bits de droite) : { pages } ou { erreur }.
#[no_mangle]
pub extern "C" fn lire(place: *mut u8, taille: usize) -> u64 {
    let octets = unsafe { Vec::from_raw_parts(place, taille, taille) };
    let resultat = match Parser::new_with_fs(Aucun).parse_section_buffer(&octets, TypedPath::derive("section.one")) {
        Ok(section) => json!({ "pages": section.page_series().iter().flat_map(|serie| serie.pages().iter()).map(decrire_page).collect::<Vec<_>>() }),
        Err(erreur) => json!({ "erreur": erreur.to_string() }),
    };
    let texte = resultat.to_string().into_bytes().into_boxed_slice();
    let longueur = texte.len() as u64;
    ((Box::into_raw(texte) as *mut u8 as u64) << 32) | longueur
}
