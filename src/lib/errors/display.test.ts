import { describe, expect, it } from "vitest";
import { DEFAULT_ERROR_TEXT, NETWORK_ERROR_TEXT, errorText } from "./display";

describe( "errorText", () => {

    it( "removes the Error: prefix of a Japanese message", () => {

        expect( errorText( new Error( "資料が見つかりません" ) ) ).toBe( "資料が見つかりません" );
        expect( errorText( "Error: 資料が見つかりません" ) ).toBe( "資料が見つかりません" );
        expect( errorText( "TypeError: Error: 失敗しました" ) ).toBe( "失敗しました" );

    } );

    it( "maps Next's masked production error and fetch failures", () => {

        expect( errorText( new Error( "An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details." ) ) ).toBe( DEFAULT_ERROR_TEXT );
        expect( errorText( new TypeError( "Failed to fetch" ) ) ).toBe( NETWORK_ERROR_TEXT );

    } );

    it( "replaces other English messages with the fallback", () => {

        expect( errorText( new Error( "duplicate key value violates unique constraint" ) ) ).toBe( DEFAULT_ERROR_TEXT );
        expect( errorText( "Not logged in", "ログインしてください" ) ).toBe( "ログインしてください" );
        expect( errorText( undefined ) ).toBe( DEFAULT_ERROR_TEXT );

    } );

    it( "reads the message of a plain object", () => {

        expect( errorText( { message: "保存に失敗しました" } ) ).toBe( "保存に失敗しました" );

    } );

} );
