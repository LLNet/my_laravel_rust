use laravel::db;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

#[model]
pub struct Post {
    pub id: i64,
    pub title: String,
    pub slug: String,
    pub excerpt: Option<String>,
    #[default]
    pub blocks: db::Json<Vec<Block>>,
    pub published_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Post {
    pub fn is_published(&self) -> bool {
        self.published_at
            .is_some_and(|published_at| published_at <= laravel::now().into())
    }
}

/// One piece of a post's body. The editor stores a list of these, in reading order.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Block {
    Heading {
        id: String,
        level: u8,
        text: String,
    },
    Paragraph {
        id: String,
        text: String,
    },
    Quote {
        id: String,
        text: String,
        cite: Option<String>,
    },
    List {
        id: String,
        ordered: bool,
        items: Vec<String>,
    },
    Image {
        id: String,
        url: String,
        alt: String,
        caption: Option<String>,
    },
    Gallery {
        id: String,
        images: Vec<GalleryImage>,
    },
    Code {
        id: String,
        language: String,
        code: String,
    },
    Callout {
        id: String,
        tone: CalloutTone,
        title: Option<String>,
        text: String,
    },
    Divider {
        id: String,
    },
    Embed {
        id: String,
        url: String,
        caption: Option<String>,
    },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct GalleryImage {
    pub url: String,
    pub alt: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CalloutTone {
    Info,
    Success,
    Warning,
    Danger,
}

#[factory(Post)]
pub struct PostFactory;

impl PostFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Post> {
        create!(Post {
            title: fake.sentence(),
            slug: fake.unique().slug(),
            excerpt: fake.sentence(),
            published_at: laravel::now(),
        })
    }

    pub fn draft(self) -> Self {
        self.state(|post, _| post.published_at(None::<Timestamp>))
    }
}
