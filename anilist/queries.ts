export const LIST = /* GraphQL */ `query ($userName: String!) {
  MediaListCollection(userName: $userName, type: ANIME) {
    lists { entries { mediaId status progress score(format: POINT_100) } }
  }
}`;
export const SHOW = /* GraphQL */ `query ($id: Int!) {
  Media(id: $id, type: ANIME) {
    id episodes format synonyms nextAiringEpisode { episode }
    title { romaji english native }
    characters(sort: [ROLE, RELEVANCE], perPage: 25) { nodes { name { full } } }
    relations { edges { relationType node { id type format episodes } } }
  }
}`;
export const SEARCH = /* GraphQL */ `query ($search: String!) {
  Page(page: 1, perPage: 10) {
    media(type: ANIME, search: $search, isAdult: false, sort: SEARCH_MATCH) { id episodes title { romaji english } }
  }
}`;
export const CATALOGUE = /* GraphQL */ `query ($page: Int!) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
      id genres
      title { romaji english }
      tags { name rank isGeneralSpoiler isMediaSpoiler isAdult }
      relations { edges { relationType node { id type } } }
    }
  }
}`;
