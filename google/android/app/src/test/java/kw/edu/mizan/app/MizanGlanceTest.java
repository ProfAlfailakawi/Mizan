package kw.edu.mizan.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.nio.file.Files;
import java.nio.file.Paths;
import org.json.JSONObject;
import org.junit.Test;

public class MizanGlanceTest {
    private static MizanGlance read(String json) throws Exception {
        return MizanGlance.parse(new JSONObject(json));
    }

    /** The fixture the server test also reads: both sides agree on the fields. */
    @Test public void readsTheServersReading() throws Exception {
        MizanGlance g = read(new String(Files.readAllBytes(Paths.get("../../../tests/fixtures/mizan-glance-reading.json")), "UTF-8"));
        assertTrue(g.live());
        assertEquals("دورك بعد 2", g.headline());
        assertEquals("2", g.hero());
        assertEquals("المتوقع قرابة 12:00 م", g.support());
    }

    @Test public void nextInLineIsAWordNotAZero() throws Exception {
        MizanGlance g = read("{\"english\":true,\"phase\":\"queue\",\"ahead\":0}");
        assertEquals("You are next", g.hero());
        assertEquals("Your turn is near", g.kicker());
    }

    @Test public void aQuietDayNamesTheDayOrTheStart() throws Exception {
        MizanGlance g = read("{\"phase\":\"idle\",\"day\":2,\"days\":4,\"startDate\":\"2027-01-12\"}");
        assertEquals("اليوم 2 من 4", g.when());
        g.day = 0;
        assertEquals("تبدأ 12 يناير", g.when());
        g.startDate = "soon";
        assertEquals("الموعد لم يُحدّد", g.when());
        g.slot = "9:00 ص";
        assertEquals("9:00 ص", g.when());
    }

    @Test public void nothingToReadIsNoFace() throws Exception {
        assertNull(MizanGlance.parse(null));
        assertNull(read("{}"));
    }
}
